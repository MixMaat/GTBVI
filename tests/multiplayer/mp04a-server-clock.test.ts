import { describe, it } from 'vitest';
import assert from 'node:assert/strict';
import { ServerClock } from '../../src/services/multiplayer/server-clock';
import { MatchSafety } from '../../src/services/multiplayer/match-safety';
import { SupabaseLobby } from "../../src/services/multiplayer/online";
import type { Reply } from "../../src/services/multiplayer/lobby";

const epoch = 1_800_000_000_000;
function harness() {
  let now=0;
  const clock=new ServerClock(()=>now);
  return {clock, at:(t:number)=>{now=t;}, observe:(server:number,sent:number,received:number)=>{now=received;return clock.observe(epoch+server,sent,received);}};
}

describe('MP-04a monotonic server clock',()=>{
  it('has no online start time before an observation',()=>{const h=harness(); assert.equal(h.clock.serverNow(),null);});
  it('bounds time by the entire round trip',()=>{const h=harness(); assert.equal(h.observe(40,0,100),true); assert.deepEqual(h.clock.reading(),{lowerMs:epoch+40,estimateMs:epoch+90,upperMs:epoch+140,uncertaintyMs:50,lastRttMs:100,sampleAgeMs:0});});
  it('advances with the monotonic timer without a new request',()=>{const h=harness();h.observe(40,0,100);h.at(500);assert.equal(h.clock.serverNow(),epoch+440);assert.equal(h.clock.reading()?.sampleAgeMs,400);});
  it('does not use midpoint as a start gate',()=>{const h=harness();h.observe(40,0,100);assert.ok(h.clock.reading()!.estimateMs>=epoch+80);assert.ok(h.clock.serverNow()!<epoch+80);h.at(140);assert.equal(h.clock.serverNow(),epoch+80);});
  it('narrows bounds with a lower latency sample',()=>{const h=harness();h.observe(40,0,100);h.observe(205,200,210);assert.equal(h.clock.reading()?.uncertaintyMs,5);assert.equal(h.clock.serverNow(),epoch+205);});
  it('does not move the clock backwards on a slow reply',()=>{const h=harness();h.observe(205,200,210);h.observe(305,300,450);assert.equal(h.clock.serverNow(),epoch+445);});
  it('rejects duplicate and out-of-order server timestamps',()=>{const h=harness();h.observe(205,200,210);assert.equal(h.observe(205,220,230),false);assert.equal(h.observe(100,50,240),false);assert.equal(h.clock.serverNow(),epoch+235);});
  it('rejects non-finite, negative-duration and excessively delayed samples',()=>{const h=harness();assert.equal(h.observe(NaN,0,1),false);assert.equal(h.observe(1,2,1),false);assert.equal(h.observe(1,0,5001),false);assert.equal(h.clock.serverNow(),null);});
  it('rejects a conflicting forward timestamp while recent bounds exist',()=>{const h=harness();h.observe(205,200,210);assert.equal(h.observe(10000,300,310),false);assert.equal(h.clock.serverNow(),epoch+305);});
  it('rejects a conflicting backward timestamp without rewinding',()=>{const h=harness();h.observe(205,200,210);assert.equal(h.observe(206,400,410),false);assert.equal(h.clock.serverNow(),epoch+405);});
  it('two clients with different monotonic origins can share a start',()=>{let a=100,b=9100;const ca=new ServerClock(()=>a),cb=new ServerClock(()=>b);ca.observe(epoch+50,0,100);cb.observe(epoch+50,9000,9100);a+=4950;b+=4950;assert.equal(ca.serverNow(),epoch+5000);assert.equal(cb.serverNow(),epoch+5000);});
  it('keeps observations isolated across rooms',()=>{const a=harness(),b=harness();a.observe(40,0,100);assert.equal(b.clock.serverNow(),null);});
});

describe('MP-04a clock observations from protected game RPCs',()=>{
  function setup(){let now=0;const observations:number[][]=[];const safety=new MatchSafety({code:'MP0401',start:epoch,playerId:'a',playerIds:['a','b'],startDelayMs:0,now:()=>now,trainerReady:()=>true,hidden:()=>false,onTrip:()=>{},onServerTime:(...args)=>{observations.push(args);}});return {safety,observations,at:(v:number)=>{now=v;}};}
  it('passes validated observations with local send and receive timestamps',async()=>{const h=setup();h.at(100);const run=h.safety.wrap(async()=>{h.at(160);return {now:epoch+120,players:[{id:'a',at:epoch+120},{id:'b',at:epoch+120}]};});await run('MP0401',epoch);assert.deepEqual(h.observations,[[epoch+120,100,160]]);});
  it('never observes a stale or invalid own sample',async()=>{const h=setup();const run=h.safety.wrap(async()=>({now:epoch+4000,players:[{id:'a',at:epoch}]}));await assert.rejects(run('MP0401',epoch));assert.equal(h.observations.length,0);});
  it('does not observe a late reply after a trip',async()=>{const h=setup();const run=h.safety.wrap(async()=>{h.at(3100);return {now:epoch+3100,players:[{id:'a',at:epoch+3100}]};});await assert.rejects(run('MP0401',epoch));assert.equal(h.observations.length,0);assert.equal(h.safety.state,'tripped');});
  it('does not observe a different match',async()=>{const h=setup();const run=h.safety.wrap(async()=>({now:epoch+100,players:[]}));await assert.rejects(run('MP0401',epoch+1));assert.equal(h.observations.length,0);});
});

// The lobby integration uses production SupabaseLobby with a fake HTTP response.
describe('MP-04a authenticated lobby integration',()=>{
  const room: NonNullable<Reply['room']>={code:'MP0401',host:'a',players:[{id:'a',name:'A',ftp:200,trainer:'simulator',ready:true},{id:'b',name:'B',ftp:200,trainer:'simulator',ready:true}],settings:{game:'sprint8',duration:5,simulator:true},startsAt:epoch+8000};
  function backend(reply:Reply){const fetcher:typeof fetch=async()=>new Response(JSON.stringify(reply));return new SupabaseLobby({url:'https://mp04.example',publicKey:'test',game:'sprint8',accessToken:async()=> 'token',onWatchError:()=>{},fetcher});}
  it('records a valid lobby RPC without changing the raw reply',async()=>{const b=backend({room,now:epoch});const reply=await b.readMatch(room.code);assert.equal(reply.now,epoch);assert.deepEqual(reply.room,room);assert.ok(b.serverNow(room.code)!>=epoch);assert.equal(b.serverNow('MP0402'),null);});
  it('never updates clock from a rejected room',async()=>{const b=backend({room:{...room,code:'MP0402'},now:epoch});await assert.rejects(b.readMatch(room.code));assert.equal(b.serverNow(room.code),null);});
  it('never updates clock from a server error or a null room',async()=>{const b=backend({room:null,now:epoch,error:'not a member'});await assert.rejects(b.readMatch(room.code));assert.equal(b.serverNow(room.code),null);const c=backend({room:null,now:epoch});await c.readMatch(room.code);assert.equal(c.serverNow(room.code),null);});
});
