import { describe, it } from 'vitest';
import assert from 'node:assert/strict';
import { MatchTelemetryOrder, type MatchTelemetrySample } from '../../src/services/multiplayer/match-telemetry';
import { LobbyRealtime } from '../../src/services/multiplayer/lobby-realtime';
import { matchTopic } from '../../src/services/multiplayer/match-realtime';
import type { LobbyTimers } from '../../src/services/multiplayer/lobby-poller';
const me='12345678-1234-1234-1234-123456789abc', peer='22222222-2222-2222-2222-222222222222', other='33333333-3333-3333-3333-333333333333';
const code='MP04D1', start=1800000000000, topic=matchTopic(code,start,me);
const packet=(at=start+1000, overrides: Record<string,unknown>={})=>({v:1,start,sender:peer,at,power:200,cadence:90,speed:32,...overrides});
const flush=async()=>{for(let i=0;i<30;i++)await Promise.resolve();};
class Timers implements LobbyTimers {
  jobs = new Map<number,()=>void>(); private next=0;
  after(fn:()=>void,_ms:number){const id=++this.next;this.jobs.set(id,fn);return ()=>{this.jobs.delete(id);};}
  every(fn:()=>void,ms:number){return this.after(fn,ms);}
  run(){const [id,fn]=[...this.jobs.entries()][0]!;this.jobs.delete(id);fn();}
}
class Socket {
  readyState=0; onopen:(()=>void)|null=null; onclose:(()=>void)|null=null; onerror:(()=>void)|null=null;
  onmessage:((event:{data:unknown})=>void)|null=null; sent:string[]=[];
  send(text:string){this.sent.push(text);}
  close(){this.readyState=3;this.onclose?.();}
  frame(event:string,payload:unknown,target=topic,ref:string|null=null){this.onmessage?.({data:JSON.stringify({event,payload,topic:target,ref})});}
  open(){this.readyState=1;this.onopen?.();this.frame('phx_reply',{status:'ok'},topic,'1');}
  telemetry(payload:unknown,target=topic){this.frame('broadcast',{type:'broadcast',event:'match_telemetry',payload},target);}
  hint(revision:string){this.frame('broadcast',{type:'broadcast',event:'match_changed',payload:{v:1,start,revision}});}
}
function channel(withPeers=true, callbackThrows=false){const timers=new Timers(),sockets:Socket[]=[],samples:MatchTelemetrySample[]=[];let hints=0,joined=0,fallback=0;
  const rt=new LobbyRealtime({url:'https://example.test',publicKey:'key',code,matchStart:start,identify:async()=>me,accessToken:async()=> 'jwt',timers,socketFactory:()=>{const s=new Socket();sockets.push(s);return s as unknown as WebSocket;},onHint:()=>{hints++;},onJoined:()=>{joined++;},onFallback:()=>{fallback++;},...(withPeers?{telemetryPeers:[me,peer,other]}:{}),onTelemetry:s=>{samples.push(s);if(callbackThrows)throw Error('subscriber');}});
  return {rt,timers,sockets,samples,hints:()=>hints,joined:()=>joined,fallback:()=>fallback,async open(){rt.start();await flush();const ws=sockets.at(-1)!;ws.open();return ws;}};
}
describe('MP-04d telemetry validation and order',()=>{
  it('projects only permitted metrics and accepts explicit null',()=>{const o=new MatchTelemetryOrder(start,[me,peer]);assert.deepEqual(o.accept(packet(start+1000,{power:null,secret:'ignore'}),me),{sender:peer,at:start+1000,power:null,cadence:90,speed:32});});
  it('rejects invalid version, wrong match, self and unknown member',()=>{const o=new MatchTelemetryOrder(start,[me,peer]);for(const x of [null,[],packet(start+1000,{v:2}),packet(start+1000,{start:start+1}),packet(start+1000,{sender:me}),packet(start+1000,{sender:other})]) assert.equal(o.accept(x,me),null);assert.equal(o.accept(packet(),other),null);});
  it('rejects missing, nonnumeric, unsafe and out of range values',()=>{const o=new MatchTelemetryOrder(start,[me,peer]);for(const x of [packet(start-1),packet(NaN),packet(1e20),packet(start+1000,{power:-1}),packet(start+1000,{power:'200'}),packet(start+1000,{power:3001}),packet(start+1000,{cadence:251}),packet(start+1000,{speed:151}),packet(start+1000,{cadence:undefined})]) assert.equal(o.accept(x,me),null);assert.equal(o.snapshot().accepted,0);});
  it('rejects duplicate and older samples but not independent participants',()=>{const o=new MatchTelemetryOrder(start,[me,peer,other]);assert.ok(o.accept(packet(),me));assert.equal(o.accept(packet(),me),null);assert.equal(o.accept(packet(start+999),me),null);assert.ok(o.accept(packet(start+999,{sender:other}),me));assert.ok(o.accept(packet(start+4000),me));assert.deepEqual(o.snapshot(),{accepted:3,rejected:2,maxSampleGapMs:3000});});
  it('accepts inclusive bounds',()=>{const o=new MatchTelemetryOrder(start,[me,peer]);assert.ok(o.accept(packet(start,{power:3000,cadence:250,speed:150}),me));assert.ok(o.accept(packet(start+1,{power:0,cadence:0,speed:0}),me));});
});
describe('MP-04d existing private receive-only transport',()=>{
  it('receives samples without waking RPC or proving status delivery',async()=>{const c=channel();try{const ws=await c.open();ws.telemetry(packet());assert.equal(c.samples.length,1);assert.equal(c.hints(),0);assert.equal(c.rt.proven,false);assert.equal(ws.sent.length,1);ws.hint('1');assert.equal(c.hints(),1);assert.equal(c.rt.proven,true);ws.telemetry(packet(start+2000));assert.equal(c.samples.length,2);assert.equal(c.hints(),1);}finally{c.rt.stop();}assert.equal(c.timers.jobs.size,0);});
  it('ignores wrong topic, self and stale match',async()=>{const c=channel();try{const ws=await c.open();ws.telemetry(packet(),matchTopic(code,start,peer));ws.telemetry(packet(start+1000,{sender:me}));ws.telemetry(packet(start+1000,{start:start+1}));assert.equal(c.samples.length,0);assert.equal(c.hints(),0);}finally{c.rt.stop();}});
  it('does not deliver telemetry without a verified roster',async()=>{const c=channel(false);try{const ws=await c.open();ws.telemetry(packet());assert.equal(c.samples.length,0);ws.hint('1');assert.equal(c.hints(),1);}finally{c.rt.stop();}});
  it('preserves order on reconnect and ignores old socket and teardown callbacks',async()=>{const c=channel();try{const old=await c.open();old.telemetry(packet());const saved=old.onmessage;old.close();c.timers.run();await flush();const ws=c.sockets.at(-1)!;assert.notEqual(ws,old);ws.open();ws.telemetry(packet());saved?.({data:JSON.stringify({topic,event:'broadcast',payload:{type:'broadcast',event:'match_telemetry',payload:packet(start+9000)}})});ws.telemetry(packet(start+2000));assert.equal(c.samples.length,2);const late=ws.onmessage;c.rt.stop();late?.({data:JSON.stringify({topic,event:'broadcast',payload:{type:'broadcast',event:'match_telemetry',payload:packet(start+3000)}})});assert.equal(c.samples.length,2);}finally{c.rt.stop();}});
  it('isolates a throwing diagnostic callback from status hints',async()=>{const c=channel(true,true);try{const ws=await c.open();ws.telemetry(packet());ws.hint('1');assert.equal(c.samples.length,1);assert.equal(c.hints(),1);}finally{c.rt.stop();}});
});
