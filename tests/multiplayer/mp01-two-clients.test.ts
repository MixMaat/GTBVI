import { describe, it } from 'vitest';
import assert from 'node:assert/strict';
import { apply, newRoom, roleFor, type Command, type GameId, type Reply, type Room, type VaultRole } from '../../src/services/multiplayer/lobby';
import { SupabaseLobby } from '../../src/services/multiplayer/online';
import { MULTIPLAYER_PROTOCOL } from '../../src/services/multiplayer/protocol';

// Two real transport clients, one in-memory RPC double. No Supabase credentials,
// no live traffic. The double uses the LOCAL reducer, not PostgreSQL semantics.
const code = 'MP0101';
function fixture(game: GameId) {
  let room: Room | null = null;
  let now = 100_000;
  let requests = 0;
  const fetcher: typeof fetch = async (input, init) => {
    requests++;
    assert.equal(String(input), 'https://mp01.example/rest/v1/rpc/gtb_lobby_v1');
    const headers = new Headers(init?.headers);
    assert.equal(headers.get('apikey'), 'test-public');
    const id = headers.get('authorization')?.replace(/^Bearer /, '');
    assert.ok(id === 'a' || id === 'b' || id === 'outsider');
    const p = JSON.parse(String(init?.body)) as { p_version: number; p_code: string; p_game: GameId; p_command: Command | {type:'read'} };
    assert.equal(p.p_version, MULTIPLAYER_PROTOCOL);
    assert.equal(p.p_code, code);
    assert.equal(p.p_game, game);
    const cmd = p.p_command;
    let reply: Reply;
    try {
      if (cmd.type === 'read') {
        if (!room?.players.some(x => x.id === id)) throw Error('Geen deelnemer');
      } else {
        if (cmd.type === 'create' && room) throw Error('Kamer bestaat al');
        if (!room && cmd.type !== 'create') throw Error('Kamer niet gevonden');
        const next = apply(room ?? newRoom(code, id, game), id, cmd, now);
        room = next.players.length ? next : null;
      }
      reply = { room, now };
    } catch (e) {
      reply = { room: null, now, error: String(e) };
    }
    return new Response(JSON.stringify(reply));
  };
  const client = (id: string) => new SupabaseLobby({ url: 'https://mp01.example', publicKey: 'test-public', accessToken: async () => id, game, fetcher, onWatchError: () => {} });
  return { a: client('a'), b: client('b'), outsider: client('outsider'), advance: (ms: number) => { now += ms; }, snapshot: () => room, requests: () => requests };
}
const cases: readonly { game: GameId; hostRole?: VaultRole; guestRole?: VaultRole }[] = [
  { game:'vault-coop', hostRole:'cadence', guestRole:'power' },
  { game:'vault-versus', hostRole:'guard', guestRole:'cracker' },
  { game:'sprint8' }, { game:'vluchten' },
];
async function joinPair(f: ReturnType<typeof fixture>, hostRole?: VaultRole) {
  await f.a.request(code, {type:'create', name:'Host', ftp:200, ...(hostRole ? {hostRole} : {})});
  const joined = await f.b.request(code, {type:'join', name:'Gast', ftp:250});
  assert.ok(joined.room);
  return joined.room;
}
async function readyPair(f: ReturnType<typeof fixture>) {
  for (const c of [f.a, f.b]) await c.request(code,{type:'trainer',trainer:'simulator'});
  for (const c of [f.a, f.b]) await c.request(code,{type:'ready',ready:true});
}

describe('MP-01 two-client baseline (mock RPC)', () => {
  for (const {game,hostRole,guestRole} of cases) {
    it(`${game}: shared start, role separation and loss of trainer`, async () => {
      const f = fixture(game);
      assert.equal(f.requests(),0);
      const joined = await joinPair(f,hostRole);
      assert.equal(joined.players.length,2);
      assert.equal(roleFor(joined,'a'),hostRole ?? null);
      assert.equal(roleFor(joined,'b'),guestRole ?? null);
      await assert.rejects(f.outsider.request(code,{type:'join',name:'Derde',ftp:200}));
      await assert.rejects(f.outsider.request(code,{type:'ready',ready:true}));
      await assert.rejects(f.b.request(code,{type:'ready',ready:true}));
      await assert.rejects(f.a.request(code,{type:'start'}));
      await readyPair(f);
      await assert.rejects(f.b.request(code,{type:'start'}));
      const started = await f.a.request(code,{type:'start'});
      assert.ok(started.room?.startsAt != null && started.room.startsAt > started.now);
      // A repeated, unchanged trainer report is a non-destructive read of shared state.
      const seen = await f.b.request(code,{type:'trainer',trainer:'simulator'});
      assert.equal(seen.room?.startsAt, started.room.startsAt);
      assert.deepEqual(seen.room, started.room);
      f.advance(100);
      const lost = await f.b.request(code,{type:'trainer',trainer:'none'});
      assert.equal(lost.room?.startsAt,null);
      assert.ok(lost.room?.players.every(p=>!p.ready));
      await assert.rejects(f.a.request(code,{type:'start'}));
      await readyPair(f);
      const restarted = await f.a.request(code,{type:'start'});
      assert.ok(restarted.room?.startsAt != null && restarted.room.startsAt > started.room.startsAt);
      await f.a.request(code,{type:'leave'});
      assert.equal(f.snapshot()?.host,'b');
      assert.equal(f.snapshot()?.startsAt,null);
      await f.b.request(code,{type:'leave'});
      assert.equal(f.snapshot(),null);
    });
  }
  it('host settings revoke readiness; disallowed simulator cannot become ready', async () => {
    const f = fixture('vault-coop');
    await joinPair(f,'power');
    await readyPair(f);
    const settings = { ...f.snapshot()!.settings, simulator:false };
    await assert.rejects(f.b.request(code,{type:'settings',settings}));
    await f.a.request(code,{type:'settings',settings});
    assert.ok(f.snapshot()?.players.every(p=>!p.ready));
    await assert.rejects(f.b.request(code,{type:'ready',ready:true}));
    await f.b.request(code,{type:'trainer',trainer:'real'});
    await f.b.request(code,{type:'ready',ready:true});
    await assert.rejects(f.a.request(code,{type:'start'}));
  });
  it('a delayed response after unsubscribing does not reach the lobby', async () => {
    let resolve!: (response: Response) => void;
    let requested!: () => void;
    const began = new Promise<void>(r=>{ requested=r; });
    const fetcher: typeof fetch = () => { requested(); return new Promise<Response>(r=>{resolve=r;}); };
    let delivered=0, errors=0;
    const lobby = new SupabaseLobby({url:'https://mp01.example',publicKey:'test-public',accessToken:async()=> 'a',game:'sprint8',fetcher,onWatchError:()=>{errors++;}});
    const off = lobby.watch(code,()=>{delivered++;});
    await began;
    off();
    resolve(new Response(JSON.stringify({room:null,now:123})));
    // Let Response.json and the polling continuation finish, without starting another poll.
    await new Promise<void>(r=>setTimeout(r,0));
    assert.equal(delivered,0);
    assert.equal(errors,0);
  });
});
