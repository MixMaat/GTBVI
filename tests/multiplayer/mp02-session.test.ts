import { describe, it } from 'vitest';
import assert from 'node:assert/strict';
import { LobbySession } from '../../src/services/multiplayer/session';
import { SupabaseLobby } from '../../src/services/multiplayer/online';
import { apply, newRoom, type GameId, type Reply, type Room, type VaultRole } from '../../src/services/multiplayer/lobby';

const code = 'MP0201';
const now = 100_000;
function pair(game: GameId = 'sprint8'): Room {
  const hostRole: VaultRole | undefined = game === 'vault-coop' ? 'power' : game === 'vault-versus' ? 'cracker' : undefined;
  let r = newRoom(code, 'a', game);
  r = apply(r, 'a', { type:'create', name:'Host', ftp:200, ...(hostRole ? {hostRole} : {}) }, now);
  r = apply(r, 'b', { type:'join', name:'Guest', ftp:250 }, now);
  for (const id of ['a','b']) r = apply(r,id,{type:'trainer',trainer:'simulator'},now);
  for (const id of ['a','b']) r = apply(r,id,{type:'ready',ready:true},now);
  return r;
}
const reply = (room: Room | null, timestamp = now): Reply => ({room,now:timestamp});
const json = (r: Reply) => new Response(JSON.stringify(r));
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((a,b) => {resolve=a; reject=b;});
  return {promise,resolve,reject};
}
const flush = () => new Promise<void>(r=>setTimeout(r,0));
function client(fetcher: typeof fetch, game: GameId = 'sprint8', onWatchError: (e: unknown)=>void = ()=>{}) {
  return new SupabaseLobby({url:'https://mp02.example',publicKey:'test',accessToken:async()=> 'a',game,fetcher,onWatchError});
}

describe('MP-02 shared lobby session, v1 compatible', () => {
  for (const game of ['sprint8','vluchten','vault-coop','vault-versus'] as const) {
    it(`${game}: two clients share a match key; next start has a new key`, async () => {
      let r = pair(game);
      let serverNow = now;
      const a = new LobbySession(code,game);
      const b = new LobbySession(code,game);
      const start = () => {r=apply(r,'a',{type:'start'},serverNow);return Promise.resolve(reply(r,serverNow));};
      await a.command({type:'start'},start);
      assert.equal(a.snapshot()?.phase,'countdown');
      assert.equal(b.acceptRead(b.beginRead()!,reply(r,serverNow)),true);
      const first = a.snapshot()!.matchId;
      assert.ok(first);
      assert.equal(b.snapshot()?.matchId,first);
      serverNow += 6000;
      assert.equal(b.acceptRead(b.beginRead()!,reply(r,serverNow)),true);
      assert.equal(b.snapshot()?.phase,'started');
      assert.equal(b.snapshot()?.matchId,first);
      await a.command({type:'settings',settings:r.settings},async()=>{
        r=apply(r,'a',{type:'settings',settings:r.settings},serverNow);return reply(r,serverNow);
      });
      assert.equal(a.snapshot()?.phase,'lobby');
      assert.equal(a.snapshot()?.matchId,null);
      for (const id of ['a','b']) r=apply(r,id,{type:'ready',ready:true},serverNow);
      await a.command({type:'start'},start);
      assert.equal(b.acceptRead(b.beginRead()!,reply(r,serverNow)),true);
      assert.notEqual(a.snapshot()?.matchId,first);
      assert.equal(a.snapshot()?.matchId,b.snapshot()?.matchId);
    });
  }
  it('ignores a read that began before a command, including a failed command', async () => {
    const s = new LobbySession(code,'sprint8');
    const old = s.beginRead()!;
    await assert.rejects(s.command({type:'start'},async()=>{throw Error('offline');}));
    assert.equal(s.acceptRead(old,reply(pair())),false);
    assert.equal(s.snapshot(),null);
    assert.equal(s.acceptRead(s.beginRead()!,reply(pair())),true);
  });
  it('ignores out-of-order reads in the same generation', () => {
    const s = new LobbySession(code,'sprint8');
    const old=s.beginRead()!, latest=s.beginRead()!;
    assert.equal(s.acceptRead(latest,reply(pair(),now+1)),true);
    assert.equal(s.acceptRead(old,reply(null)),false);
    assert.equal(s.snapshot()?.phase,'lobby');
  });
  it('serializes mutations, rejects concurrent duplicate start, and preserves leave', async () => {
    const s = new LobbySession(code,'sprint8');
    const wait = deferred<Reply>(); const called: string[]=[];
    const start = s.command({type:'start'},()=>{called.push('start');return wait.promise;});
    await assert.rejects(s.command({type:'start'},async()=>{throw Error('must not run');}),/loopt al/);
    const left = s.command({type:'leave'},async()=>{called.push('leave');return reply(null);});
    assert.equal(s.beginRead(),null);
    assert.deepEqual(called,['start']);
    wait.resolve(reply(apply(pair(),'a',{type:'start'},now)));
    await start; await left;
    assert.deepEqual(called,['start','leave']);
    assert.equal(s.snapshot()?.phase,'outside');
    assert.equal(s.snapshot()?.matchId,null);
  });
  it('rejects malformed, cross-room and cross-game replies without replacing state', async () => {
    const s = new LobbySession(code,'sprint8');
    const good=pair();
    assert.equal(s.acceptRead(s.beginRead()!,reply(good)),true);
    for (const bad of [ {...good,code:'OTHER1'}, pair('vluchten'), {...good,players:[good.players[0]!,good.players[0]!]}, {...good,startsAt:now+5000,players:[good.players[0]!]} ]) {
      await assert.rejects(s.command({type:'ready',ready:true},async()=>reply(bad)),/Ongeldig lobbyantwoord/);
      assert.equal(s.snapshot()?.phase,'lobby');
      assert.deepEqual(s.snapshot()?.playerIds,['a','b']);
    }
  });
  it('does not expose mutable session internals; leave clears local membership', async () => {
    const s = new LobbySession(code,'sprint8');
    const r=pair();
    s.acceptRead(s.beginRead()!,reply(r));
    const copy=s.snapshot()!;
    (copy.playerIds as string[]).pop();
    assert.deepEqual(s.snapshot()?.playerIds,['a','b']);
    const other=apply(r,'a',{type:'leave'},now);
    const result=await s.command({type:'leave'},async()=>reply(other));
    assert.equal(result.room?.host,'b');
    assert.equal(s.snapshot()?.phase,'outside');
  });
  it('online transport discards a delayed poll after a start, without changing RPC body', async () => {
    const pending=deferred<Response>(); const began=deferred<void>();
    const r=pair(); let delivered=0; let errors=0;
    const c=client(async(input,init)=>{
      assert.equal(String(input),'https://mp02.example/rest/v1/rpc/gtb_lobby_v1');
      const p=JSON.parse(String(init?.body));
      assert.equal(p.p_version,1); assert.equal(p.p_code,code); assert.equal(p.p_game,'sprint8');
      assert.ok(init?.signal);
      if(p.p_command.type==='read'){began.resolve();return pending.promise;}
      assert.deepEqual(p.p_command,{type:'start'});
      return json(reply(apply(r,'a',{type:'start'},now)));
    },'sprint8',()=>{errors++;});
    const stop=c.watch(code,()=>{delivered++;});
    try {
      await began.promise;
      await c.request(code,{type:'start'});
      pending.resolve(json(reply(r)));
      await flush();
      assert.equal(delivered,0); assert.equal(errors,0);
      assert.equal(c.sessionSnapshot(code)?.phase,'countdown');
    } finally {stop();}
  });
  it('online transport discards a delayed error after leave', async () => {
    const pending=deferred<Response>(); const began=deferred<void>(); let errors=0;
    const c=client(async(_input,init)=>{
      if(JSON.parse(String(init?.body)).p_command.type==='read'){began.resolve();return pending.promise;}
      return json(reply(null));
    },'sprint8',()=>{errors++;});
    const stop=c.watch(code,()=>{throw Error('stale callback');});
    try {
      await began.promise;
      await c.request(code,{type:'leave'});
      pending.reject(Error('old request failed'));
      await flush();
      assert.equal(errors,0);
      assert.equal(c.sessionSnapshot(code)?.phase,'outside');
    } finally {stop();}
  });
  it('a current poll still reports errors and a current successful poll is delivered', async () => {
    const r=pair(); const seen=deferred<Reply>();
    const c=client(async()=>json(reply(r)));
    const off=c.watch(code,seen.resolve);
    try {assert.deepEqual(await seen.promise,reply(r));assert.equal(c.sessionSnapshot(code)?.phase,'lobby');} finally {off();}
    const failed=deferred<unknown>();
    const bad=client(async()=>{throw Error('network');},'sprint8',failed.resolve);
    const offBad=bad.watch(code,()=>{throw Error('unexpected success');});
    try {assert.match(String(await failed.promise),/network/);} finally {offBad();}
  });
});
