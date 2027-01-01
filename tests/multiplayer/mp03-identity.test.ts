import { describe, it } from 'vitest';
import assert from 'node:assert/strict';
import { OnlineIdentity } from '../../src/services/multiplayer/identity';
import { createOnlineLobby } from '../../src/services/multiplayer/online';
import type { GameId, Reply } from '../../src/services/multiplayer/lobby';

const url = 'https://mp03.example';
const key = 'public-test-key';
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), {status});
const credentials = (n: number, id = 'player-a') => ({access_token:`access-${n}`, refresh_token:`refresh-${n}`, user:{id}, expires_in:60});
const deferred = <T>() => { let resolve!: (v:T)=>void; const promise = new Promise<T>(r=>{resolve=r;}); return {promise,resolve}; };
function harness() {
  let time = 0;
  let calls: {path:string; body:unknown; auth:string|null; signal:AbortSignal|null|undefined}[] = [];
  let next: (path:string, body:unknown) => Response | Promise<Response> = () => json(credentials(1));
  const fetcher: typeof fetch = async (input, init) => {
    const u = new URL(String(input));
    const path = u.pathname+u.search;
    const body = JSON.parse(String(init?.body ?? 'null')) as unknown;
    calls.push({path,body,auth:new Headers(init?.headers).get('Authorization'),signal:init?.signal});
    return next(path,body);
  };
  const options = {url, publicKey:key, now:()=>time, fetcher};
  return {options, identity:new OnlineIdentity(options), calls:()=>calls, reset:()=>{calls=[];}, advance:(ms:number)=>{time+=ms;}, respond:(fn:typeof next)=>{next=fn;}};
}
const signup='/auth/v1/signup';
const refresh='/auth/v1/token?grant_type=refresh_token';

describe('MP-03 shared authentication recovery', () => {
  it('is lazy and shares a single signup across concurrent requests', async () => {
    const h=harness(); assert.equal(h.calls().length,0);
    assert.deepEqual(await Promise.all([h.identity.identify(),h.identity.accessToken(),h.identity.accessToken()]),['player-a','access-1','access-1']);
    assert.equal(h.calls().length,1); assert.equal(h.calls()[0]?.path,signup);
    assert.ok(h.calls()[0]?.signal);
  });
  it('refreshes before expiry, preserves uid and rotates the refresh token', async () => {
    const h=harness(); await h.identity.identify(); h.advance(50000);
    h.respond(()=>json(credentials(2)));
    assert.deepEqual(await Promise.all([h.identity.accessToken(),h.identity.identify(),h.identity.accessToken()]),['access-2','player-a','access-2']);
    assert.equal(h.calls().length,2); assert.equal(h.calls()[1]?.path,refresh); assert.deepEqual(h.calls()[1]?.body,{refresh_token:'refresh-1'});
    h.advance(50000); h.respond(()=>json(credentials(3))); assert.equal(await h.identity.accessToken(),'access-3');
    assert.deepEqual(h.calls()[2]?.body,{refresh_token:'refresh-2'});
  });
  it('recovers after temporary network failure without creating a new uid', async () => {
    const h=harness(); await h.identity.identify(); h.advance(50000);
    h.respond(()=>{throw Error('offline');}); await assert.rejects(h.identity.accessToken(),/offline/);
    await assert.rejects(h.identity.accessToken(),/hersteld/); assert.equal(h.calls().length,2);
    h.advance(1500); h.respond(()=>json(credentials(2))); assert.equal(await h.identity.identify(),'player-a');
    assert.deepEqual(h.calls().map(c=>c.path),[signup,refresh,refresh]);
  });
  it('does not silently sign up when the refresh is permanently rejected', async () => {
    const h=harness(); await h.identity.identify(); h.advance(50000); h.respond(()=>json({},400));
    await assert.rejects(h.identity.accessToken(),/400/); h.advance(60000);
    await assert.rejects(h.identity.identify(),/niet herstelbaar/); assert.equal(h.calls().length,2);
  });
  it('rejects a refresh response that changes the player identity', async () => {
    const h=harness(); await h.identity.identify(); h.advance(50000); h.respond(()=>json(credentials(2,'other')));
    await assert.rejects(h.identity.accessToken(),/identiteit gewijzigd/); await assert.rejects(h.identity.identify(),/niet herstelbaar/);
  });
  it('rejects incomplete credentials instead of using an unrefreshable session', async () => {
    const h=harness(); h.respond(()=>json({access_token:'a',user:{id:'b'},expires_in:60}));
    await assert.rejects(h.identity.identify(),/Ongeldig antwoord/);
  });
  it('does not invalidate a newer token on a delayed 401', async () => {
    const h=harness(); await h.identity.identify(); const late=deferred<Response>();
    h.respond(path=>path.startsWith('/rest/')?late.promise:json(credentials(2)));
    const pending=h.identity.fetchRpc(`${url}/rest/v1/rpc/test`,{headers:{Authorization:'Bearer access-1'}});
    h.advance(50000); assert.equal(await h.identity.accessToken(),'access-2'); late.resolve(json({},401)); await pending;
    assert.equal(await h.identity.accessToken(),'access-2'); assert.equal(h.calls().length,3);
  });
  it('rejects insecure configuration before transmitting credentials', async () => {
    const h=harness(); const bad=new OnlineIdentity({...h.options,url:'http://mp03.example'});
    await assert.rejects(bad.identify(),/niet geconfigureerd/); assert.equal(h.calls().length,0);
  });
  for(const game of ['sprint8','vluchten','vault-coop','vault-versus'] as const satisfies readonly GameId[]) {
    it(`${game}: uses the same identity and match parameters after a rejected token, with no RPC replay`, async () => {
      const h=harness(); const online=createOnlineLobby(game,()=>{},h.options);
      assert.equal(await online.identify(),'player-a');
      const roomCode='MP0301', start=100000;
      const lobbyReply:Reply={room:null,now:100000};
      h.respond(()=>json(lobbyReply)); await online.backend.request(roomCode,{type:'leave'});
      const call=()=>game==='sprint8'?online.exchange(roomCode,start,{power:150,cadence:80,speed:30}):game==='vluchten'?online.chase(roomCode,start,{power:150,cadence:80,activate:null,serial:0,stop:false},null):online.coop(roomCode,start,{power:150,cadence:80,choice:null,stop:false},null);
      h.reset(); h.respond(()=>json({},401)); await assert.rejects(call(),/401/);
      assert.equal(h.calls().length,1); const failed=h.calls()[0]; assert.ok(failed);
      h.respond(path=>path===refresh?json(credentials(2)):json({now:100000,players:game==='sprint8'?[]:{},state:null}));
      await call(); assert.equal(await online.identify(),'player-a');
      const calls=h.calls(); assert.equal(calls.length,3); assert.equal(calls[1]?.path,refresh);
      assert.equal(calls[2]?.auth,'Bearer access-2'); assert.equal(calls[2]?.path,failed.path); assert.deepEqual(calls[2]?.body,failed.body);
      assert.ok(calls[2]?.signal);
    });
  }
  it('does not replay a lobby mutation after a 401; next explicit request refreshes', async () => {
    const h=harness(); const online=createOnlineLobby('sprint8',()=>{},h.options); await online.identify();
    h.respond(()=>json({},401)); await assert.rejects(online.backend.request('MP0301',{type:'start'}),/401/);
    assert.equal(h.calls().length,2);
    h.respond(path=>path===refresh?json(credentials(2)):json({room:null,now:100000}));
    await online.backend.request('MP0301',{type:'leave'});
    assert.equal(h.calls().length,4); assert.equal(h.calls()[2]?.path,refresh);
    assert.deepEqual(h.calls()[3]?.body,{p_version:1,p_code:'MP0301',p_game:'sprint8',p_command:{type:'leave'}});
  });
});

describe('MP-03 vault input safety', () => {
  const validState = {phase:'vault',remaining:30,round:1,difficulty:1,opening:20,alarms:0,money:0,target:85,step:1,steps:3,progress:.4,paused:false};
  it('accepts a normal host snapshot and a null initial state', async () => {
    const h=harness(); const online=createOnlineLobby('vault-coop',()=>{},h.options); await online.identify();
    const players={'player-a':{at:100000,power:150,cadence:80,choice:null,stop:false}};
    h.respond(()=>json({now:100000,players,state:validState}));
    const input={power:150,cadence:80,choice:null,stop:false};
    assert.deepEqual((await online.coop('MP0301',100000,input,null)).state,validState);
    h.respond(()=>json({now:100000,players:{},state:null})); assert.equal((await online.coop('MP0301',100000,input,null)).state,null);
  });
  it('rejects invalid difficulty before the UI can derive an ERG target', async () => {
    const h=harness(); const online=createOnlineLobby('vault-coop',()=>{},h.options); await online.identify();
    for (const invalid of [-1,4,1.5,'1',null]) {
      h.respond(()=>json({now:100000,players:{},state:{...validState,difficulty:invalid}}));
      await assert.rejects(online.coop('MP0301',100000,{power:150,cadence:80,choice:null,stop:false},null),/Ongeldig online kluisantwoord/);
    }
  });
  it('rejects malformed peer and state data', async () => {
    const h=harness(); const online=createOnlineLobby('vault-versus',()=>{},h.options); await online.identify();
    const input={power:150,cadence:80,choice:null,stop:false};
    for (const value of [{now:100000,players:[],state:null},{now:100000,players:{other:{at:100000,power:'100',cadence:80,choice:null,stop:false}},state:null},{now:100000,players:{},state:{...validState,phase:'other'}},{now:100000,players:{},state:{...validState,scores:[1,'2']}}]) {
      h.respond(()=>json(value)); await assert.rejects(online.coop('MP0301',100000,input,null),/Ongeldig online kluisantwoord/);
    }
  });
});
