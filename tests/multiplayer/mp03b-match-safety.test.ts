import { describe, it } from 'vitest';
import assert from 'node:assert/strict';
import { MatchSafety, type MatchSafetyReason } from '../../src/services/multiplayer/match-safety';
import { mountOnlineMatch, sameOnlineMatch } from '../../src/ui/online-match-safety';
import { createOnlineLobby } from '../../src/services/multiplayer/online';
import type { Room, Reply } from '../../src/services/multiplayer/lobby';
import type { ControlLeaseHandle } from '../../src/types/game';

const start=100000, code='ABC123';
const deferred=<T>()=>{let resolve!:(v:T)=>void;const promise=new Promise<T>(r=>{resolve=r;});return {promise,resolve};};
function leaseMock() {
  let active=true, releases=0, commands=0, touches=0;
  const lease:ControlLeaseHandle={get active(){return active;},release(){releases++;active=false;},setTargetPower(){commands++;},setSimulation(){commands++;},touch(){touches++;}};
  return {lease,lose:()=>{active=false;},releases:()=>releases,commands:()=>commands,touches:()=>touches};
}
function harness(delay=0, playerIds=['a','b']) {
  let now=0, ready=true, hidden=false;
  const reasons:MatchSafetyReason[]=[];
  const safety=new MatchSafety({code,start,playerId:'a',playerIds,startDelayMs:delay,now:()=>now,trainerReady:()=>ready,hidden:()=>hidden,onTrip:r=>{reasons.push(r);}});
  return {safety,reasons,advance:(ms:number)=>{now+=ms;},ready:(r:boolean)=>{ready=r;},hidden:(h:boolean)=>{hidden=h;},reply:(peers=true)=>({now:start+now,players:Object.fromEntries((peers?playerIds:['a']).map(id=>[id,{at:start+now}]))})};
}
const room:Room={code,host:'a',settings:{game:'vault-coop',duration:5,simulator:true,hostRole:'power'},startsAt:start,players:[{id:'a',name:'A',ftp:200,trainer:'real',ready:true},{id:'b',name:'B',ftp:220,trainer:'real',ready:true}]};
const lobbyReply=():Reply=>({room:structuredClone(room),now:start+10});

// Deterministic local clock, simulated transport and mock lease: no real hardware.
describe('MP-03b generic match safety',()=>{
  it('continues the same match after a short network error without replay or lease replacement',async()=>{
    const h=harness(), m=leaseMock(), lease=h.safety.attachLease(m.lease)!; let calls=0;
    const rpc=h.safety.wrap(async(c:string,s:number)=>{assert.equal(c,code);assert.equal(s,start);if(++calls===1)throw Error('offline');return h.reply();});
    await assert.rejects(rpc(code,start),/offline/); h.advance(1000); assert.ok(h.safety.check());
    await rpc(code,start); lease.setTargetPower(120); assert.equal(m.commands(),1); assert.equal(m.releases(),0); assert.equal(calls,2); assert.equal(h.safety.state,'active');
  });
  it('releases after three seconds of silence even if the request has not returned',async()=>{
    const h=harness(), m=leaseMock(), lease=h.safety.attachLease(m.lease)!;
    const d=deferred<ReturnType<typeof h.reply>>(); const rpc=h.safety.wrap(()=>d.promise);
    const pending=rpc(code,start); h.advance(3000); assert.equal(h.safety.check(),false); assert.deepEqual(h.reasons,['network']); assert.equal(m.releases(),1);
    lease.touch(); lease.setTargetPower(250); d.resolve(h.reply()); await assert.rejects(pending,/beëindigd/);
    assert.equal(m.touches(),0); assert.equal(m.commands(),0); assert.equal(lease.active,false); assert.equal(h.safety.check(),false);
  });
  it('does not let invalid or old replies refresh the deadline',async()=>{
    const h=harness(); let r=h.reply(); const rpc=h.safety.wrap(async()=>r);
    await rpc(code,start); h.advance(2000); await assert.rejects(rpc(code,start),/Verouderd/);
    r={now:start+2000,players:{b:{at:start+2000}}};await assert.rejects(rpc(code,start),/eigen/);
    h.advance(1000); assert.equal(h.safety.check(),false); assert.deepEqual(h.reasons,['network']);
  });
  it('tracks all peers rather than a fixed opponent even with successful own samples',async()=>{
    const h=harness(0,['a','b','c']);const rpc=h.safety.wrap(async()=>h.reply(false));
    for(let i=0;i<5;i++){await rpc(code,start);h.advance(1000);}
    assert.equal(h.safety.check(),false); assert.deepEqual(h.reasons,['peer']);
  });
  it('uses the age of a peer sample, not the age of its containing response',async()=>{
    const h=harness();let reply=h.reply();const rpc=h.safety.wrap(async()=>reply);await rpc(code,start);
    h.advance(2500);reply={now:start+2500,players:{a:{at:start+2500},b:{at:start}}};await rpc(code,start);
    h.advance(2500);assert.equal(h.safety.check(),false);assert.deepEqual(h.reasons,['peer']);
  });
  it('does not refresh the deadline by the time a delayed response spends in transit',async()=>{
    const h=harness(), d=deferred<ReturnType<typeof h.reply>>();const rpc=h.safety.wrap(()=>d.promise);
    const pending=rpc(code,start);h.advance(2500);d.resolve(h.reply());await pending;
    h.advance(500);assert.equal(h.safety.check(),false);assert.deepEqual(h.reasons,['network']);
  });
  it('accepts both array and keyed player reply formats',async()=>{
    const h=harness();const rpc=h.safety.wrap(async()=>({now:start,players:[{id:'a',at:start},{id:'b',at:start}]}));await rpc(code,start);assert.ok(h.safety.check());
  });
  it('does not count the countdown as a gameplay network timeout',()=>{
    const h=harness(8000); h.advance(8000);assert.ok(h.safety.check());h.advance(2999);assert.ok(h.safety.check());h.advance(1);assert.equal(h.safety.check(),false);
  });
  it('still trips during countdown if the trainer disconnects',()=>{
    const h=harness(8000);h.ready(false);assert.equal(h.safety.check(),false);h.ready(true);assert.equal(h.safety.check(),false);assert.deepEqual(h.reasons,['trainer']);
  });
  it('never restores an externally released lease',()=>{
    const h=harness(),m=leaseMock();const lease=h.safety.attachLease(m.lease)!;m.lose();assert.equal(h.safety.check(),false);assert.equal(m.releases(),0);lease.setSimulation(5);assert.equal(m.commands(),0);assert.deepEqual(h.reasons,['trainer']);
  });
  it('releases once on hidden tab and does not re-arm when visible',()=>{
    const h=harness(),m=leaseMock();h.safety.attachLease(m.lease);h.hidden(true);assert.equal(h.safety.check(),false);h.hidden(false);assert.equal(h.safety.check(),false);h.safety.dispose();assert.equal(m.releases(),1);assert.deepEqual(h.reasons,['hidden']);
  });
  it('rejects a different room or start before invoking the transport',async()=>{
    const h=harness();let calls=0;const rpc=h.safety.wrap(async()=>{calls++;return h.reply();});await assert.rejects(rpc(code,start+1),/referentie/);assert.equal(calls,0);assert.deepEqual(h.reasons,['match']);
  });
  it('does not mount a new lease on an already ended session',()=>{
    const h=harness(),m=leaseMock();h.safety.dispose();assert.throws(()=>h.safety.attachLease(m.lease),/niet beschikbaar/);assert.equal(m.releases(),1);
  });
  it('normal release is not a connection fault and allows explicit stop',async()=>{
    const h=harness(),m=leaseMock();const lease=h.safety.attachLease(m.lease)!;let calls=0;
    const rpc=h.safety.wrap(async(_c:string,_s:number,_input:{stop:boolean})=>{calls++;return h.reply();});lease.release();h.advance(10000);assert.equal(h.safety.check(),false);assert.equal(h.safety.state,'finished');assert.deepEqual(h.reasons,[]);
    await assert.rejects(rpc(code,start,{stop:false}),/niet beschikbaar/);await rpc(code,start,{stop:true});h.safety.dispose();await rpc(code,start,{stop:true});await assert.rejects(rpc(code,start,{stop:true}),/beëindigd/);assert.equal(calls,2);assert.equal(m.releases(),1);
  });
  it('does not send a terminal stop concurrently with an outstanding sample',async()=>{
    const h=harness(),d=deferred<ReturnType<typeof h.reply>>();let calls=0;
    const rpc=h.safety.wrap((_c:string,_s:number,_input:{stop:boolean})=>{calls++;return d.promise;});const pending=rpc(code,start,{stop:false});h.safety.dispose();await assert.rejects(rpc(code,start,{stop:true}),/beëindigd/);d.resolve(h.reply());await assert.rejects(pending,/beëindigd/);assert.equal(calls,1);
  });
  it('rechecks the first Sprint sample and ignores delayed verification after dispose',async()=>{
    const h=harness(),d=deferred<void>();let calls=0;const rpc=h.safety.wrap(async()=>{calls++;return h.reply();},undefined,()=>d.promise);const pending=rpc(code,start);h.safety.dispose();d.resolve();await assert.rejects(pending,/beëindigd/);assert.equal(calls,0);
  });
  it('does not treat a normally completed Sprint as a fault',async()=>{
    const h=harness();const rpc=h.safety.wrap(async()=>h.reply(),()=>true);await rpc(code,start);h.advance(20000);assert.equal(h.safety.check(),false);assert.equal(h.safety.state,'finished');assert.deepEqual(h.reasons,[]);
  });
});

describe('MP-03b match verification',()=>{
  it('requires the same participants, settings and server start',()=>{
    assert.ok(sameOnlineMatch(room,lobbyReply(),'a'));const r=lobbyReply();r.room!.startsAt=start+1;assert.equal(sameOnlineMatch(room,r,'a'),false);
    const r2=lobbyReply();r2.room!.players[1]!.ftp=250;assert.equal(sameOnlineMatch(room,r2,'a'),false);
    const r3=lobbyReply();r3.room!.settings.hostRole='cadence';assert.equal(sameOnlineMatch(room,r3,'a'),false);
    const r4=lobbyReply();r4.room!.players[1]!.ready=false;assert.equal(sameOnlineMatch(room,r4,'a'),false);
  });
  it('uses a read-only lobby command, never join or start',async()=>{
    const bodies:unknown[]=[];const fetcher:typeof fetch=async(input,init)=>{
      if(String(input).includes('/auth/'))return new Response(JSON.stringify({access_token:'access',refresh_token:'refresh',user:{id:'a'},expires_in:60}));
      bodies.push(JSON.parse(String(init?.body)));return new Response(JSON.stringify(lobbyReply()));
    };
    const online=createOnlineLobby('vault-coop',()=>{}, {url:'https://example.test',publicKey:'test',fetcher});
    assert.ok(sameOnlineMatch(room,await online.backend.readMatch(code),'a'));
    assert.deepEqual(bodies,[{p_version:1,p_code:code,p_game:'vault-coop',p_command:{type:'read'}}]);assert.equal(online.backend.sessionSnapshot(code),null);
  });
});

// Exercise the actual browser lifecycle wrapper with EventTarget stand-ins.
function browserMock(){
  const doc=Object.assign(new EventTarget(),{hidden:false}), win=new EventTarget();
  return {doc,win,environment:{document:doc,window:win}};
}
const flush=async()=>{for(let i=0;i<8;i++)await Promise.resolve();};
describe('MP-03b online mount lifecycle',()=>{
  it('does not open a game from an obsolete lobby snapshot',async()=>{
    const b=browserMock();let mounted=0;const messages:string[]=[];const bad=lobbyReply();bad.room!.startsAt=null;
    const stop=mountOnlineMatch({room,id:'a',environment:b.environment,trainer:()=> 'real',read:async()=>bad,notify:m=>messages.push(m)},()=>{mounted++;return ()=>{};});
    try{await flush();assert.equal(mounted,0);assert.ok(messages.at(-1)?.includes('niet meer geldig'));}finally{stop();}
  });
  it('never mounts after leaving during pending verification',async()=>{
    const b=browserMock(),d=deferred<Reply>();let mounted=0;
    const stop=mountOnlineMatch({room,id:'a',environment:b.environment,trainer:()=> 'real',read:()=>d.promise,notify:()=>{}},()=>{mounted++;return ()=>{};});
    try{stop();d.resolve(lobbyReply());await flush();assert.equal(mounted,0);}finally{stop();}
  });
  it('never mounts after hidden-then-visible during verification',async()=>{
    const b=browserMock(),d=deferred<Reply>();let mounted=0;
    const stop=mountOnlineMatch({room,id:'a',environment:b.environment,trainer:()=> 'real',read:()=>d.promise,notify:()=>{}},()=>{mounted++;return ()=>{};});
    try{b.doc.hidden=true;b.doc.dispatchEvent(new Event('visibilitychange'));b.doc.hidden=false;d.resolve(lobbyReply());await flush();assert.equal(mounted,0);}finally{stop();}
  });
  it('cleans up the mounted game exactly once on page hide',async()=>{
    const b=browserMock(),m=leaseMock();let mounted=0,disposed=0;
    const stop=mountOnlineMatch({room,id:'a',environment:b.environment,trainer:()=> 'real',read:async()=>lobbyReply(),notify:()=>{}},s=>{mounted++;s.attachLease(m.lease);return ()=>{disposed++;};});
    try{await flush();assert.equal(mounted,1);b.win.dispatchEvent(new Event('pagehide'));stop();assert.equal(disposed,1);assert.equal(m.releases(),1);}finally{stop();}
  });
  it('releases the lease if mounting throws after acquisition',async()=>{
    const b=browserMock(),m=leaseMock();const messages:string[]=[];
    const stop=mountOnlineMatch({room,id:'a',environment:b.environment,trainer:()=> 'real',read:async()=>lobbyReply(),notify:m=>messages.push(m)},s=>{s.attachLease(m.lease);throw Error('mount failed');});
    try{await flush();assert.equal(m.releases(),1);assert.ok(messages.at(-1)?.includes('mount failed'));}finally{stop();}
  });
});
