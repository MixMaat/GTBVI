import { describe, it } from 'vitest';
import assert from 'node:assert/strict';
import { LobbyRealtime, lobbyTopic, realtimeSocketUrl } from '../../src/services/multiplayer/lobby-realtime';
import { LobbyPoller, lobbyPollDelay, type LobbyTimers } from '../../src/services/multiplayer/lobby-poller';
import { SupabaseLobby } from '../../src/services/multiplayer/online';
import type { Reply } from '../../src/services/multiplayer/lobby';

const uid = '12345678-1234-1234-1234-123456789abc';
const peer = '22222222-2222-2222-2222-222222222222';
const code = 'MP04B1';
const topic = lobbyTopic(code, uid);
const flush = async () => { for (let i=0;i<20;i++) await Promise.resolve(); };
class ManualTimers implements LobbyTimers {
  now = 0;
  private n = 0;
  private jobs = new Map<number, {at:number; period:number; fn:()=>void}>();
  private add(fn:()=>void, ms:number, repeat:boolean) {
    const id=++this.n; this.jobs.set(id,{at:this.now+ms,period:repeat?ms:0,fn});
    return () => { this.jobs.delete(id); };
  }
  after(fn:()=>void, ms:number) { return this.add(fn,ms,false); }
  every(fn:()=>void, ms:number) { return this.add(fn,ms,true); }
  get pending() { return this.jobs.size; }
  async advance(ms:number) {
    const end=this.now+ms;
    await flush();
    for (;;) {
      const next=[...this.jobs.entries()].sort((a,b)=>a[1].at-b[1].at)[0];
      if(!next || next[1].at>end) break;
      const [id,job]=next; this.now=job.at;
      if(job.period) job.at+=job.period; else this.jobs.delete(id);
      job.fn(); await flush();
    }
    this.now=end; await flush();
  }
}
class FakeSocket {
  readyState=0;
  onopen:(()=>void)|null=null;
  onmessage:((event:{data:unknown})=>void)|null=null;
  onclose:(()=>void)|null=null;
  onerror:(()=>void)|null=null;
  sent:Record<string,unknown>[]=[];
  send(text:string) { this.sent.push(JSON.parse(text)); }
  close() { this.readyState=3; this.onclose?.(); }
  open() { this.readyState=1; this.onopen?.(); }
  frame(event:string, payload:unknown, target=topic, ref:string|null=null, join_ref:string|null=null) {
    this.onmessage?.({data:JSON.stringify({event,payload,topic:target,ref,join_ref})});
  }
  ack(status='ok') { this.frame('phx_reply',{status},topic,'1','1'); }
  hint(target=topic, version=1) { this.frame('broadcast',{type:'broadcast',event:'room_changed',payload:{v:version}},target); }
}
function channel() {
  const timers=new ManualTimers(), sockets:FakeSocket[]=[], urls:string[]=[];
  let token='jwt-1', hints=0, fallbacks=0;
  const rt=new LobbyRealtime({url:'https://project.example',publicKey:'public-key',code,
    identify:async()=>uid,accessToken:async()=>token,onHint:()=>{hints++;},onFallback:()=>{fallbacks++;},timers,
    socketFactory:url=>{urls.push(url);const ws=new FakeSocket();sockets.push(ws);return ws as unknown as WebSocket;}});
  return {rt,timers,sockets,urls,setToken:(t:string)=>{token=t;},hints:()=>hints,fallbacks:()=>fallbacks,
    async open(){rt.start();await flush();const ws=sockets.at(-1)!;ws.open();ws.ack();return ws;}};
}

describe('MP-04b private receive-only lobby transport',()=>{
  it('uses the documented secure socket URL, without JWT in the URL',()=>{
    const url=new URL(realtimeSocketUrl('https://project.example','public-key'));
    assert.equal(url.protocol,'wss:'); assert.equal(url.pathname,'/realtime/v1/websocket');
    assert.equal(url.searchParams.get('apikey'),'public-key'); assert.equal(url.searchParams.get('vsn'),'1.0.0');
    assert.equal(url.searchParams.has('access_token'),false); assert.throws(()=>realtimeSocketUrl('http://project.example','key'));
  });
  it('validates room and member topic components',()=>{
    assert.equal(topic,`realtime:gtbvi:lobby:v1:${code}:${uid}`);
    assert.notEqual(topic,lobbyTopic(code,peer)); assert.throws(()=>lobbyTopic('BAD:01',uid)); assert.throws(()=>lobbyTopic(code,'other'));
  });
  it('joins a private channel with the same online access token, no presence or database subscription',async()=>{
    const h=channel();const ws=await h.open();
    assert.deepEqual(ws.sent[0],{topic,event:'phx_join',payload:{config:{private:true,broadcast:{ack:false,self:false},presence:{enabled:false,key:''},postgres_changes:[]},access_token:'jwt-1'},ref:'1',join_ref:'1'});
    assert.equal(h.rt.proven,false);assert.equal(h.urls[0]!.includes('jwt-1'),false);h.rt.stop();assert.equal(h.timers.pending,0);
  });
  it('only accepts a matching versioned hint after a successful join',async()=>{
    const h=channel();h.rt.start();await flush();const ws=h.sockets[0]!;ws.open();ws.hint();assert.equal(h.hints(),0);
    ws.ack();ws.hint(lobbyTopic(code,peer));ws.hint(topic,2);ws.frame('broadcast',{event:'room_changed',type:'broadcast',payload:null});
    ws.onmessage?.({data:'bad json'});assert.equal(h.hints(),0);ws.hint();assert.equal(h.hints(),1);assert.equal(h.rt.proven,true);h.rt.stop();
  });
  it('ignores a stale join ref and unrelated replies',async()=>{
    const h=channel();h.rt.start();await flush();const ws=h.sockets[0]!;ws.open();
    ws.frame('phx_reply',{status:'ok'},topic,'1','old');ws.frame('phx_reply',{status:'ok'},topic,'999');ws.hint();assert.equal(h.hints(),0);
    ws.ack();ws.hint();assert.equal(h.hints(),1);h.rt.stop();
  });
  it('falls back immediately after a previously proven socket closes, then rejoins with backoff',async()=>{
    const h=channel();const ws=await h.open();ws.hint();const old=ws.onmessage;ws.close();
    assert.equal(h.rt.proven,false);assert.equal(h.fallbacks(),1);old?.({data:JSON.stringify({event:'broadcast',topic,payload:{type:'broadcast',event:'room_changed',payload:{v:1}}})});assert.equal(h.hints(),1);
    await h.timers.advance(4999);assert.equal(h.sockets.length,1);await h.timers.advance(1);assert.equal(h.sockets.length,2);h.rt.stop();assert.equal(h.timers.pending,0);
  });
  it('backs off after rejected private authorization without marking realtime proven',async()=>{
    const h=channel();h.rt.start();await flush();const ws=h.sockets[0]!;ws.open();ws.ack('error');
    assert.equal(ws.readyState,3);assert.equal(h.rt.proven,false);await h.timers.advance(5000);const second=h.sockets[1]!;second.open();second.ack('error');
    await h.timers.advance(9999);assert.equal(h.sockets.length,2);await h.timers.advance(1);assert.equal(h.sockets.length,3);h.rt.stop();
  });
  it('times out a silent socket join',async()=>{
    const h=channel();h.rt.start();await flush();const ws=h.sockets[0]!;ws.open();await h.timers.advance(10000);assert.equal(ws.readyState,3);assert.equal(h.rt.proven,false);h.rt.stop();
  });
  it('sends heartbeat and falls back when the acknowledgement is missing',async()=>{
    const h=channel();const ws=await h.open();ws.hint();await h.timers.advance(20000);
    assert.deepEqual(ws.sent.at(-1),{topic:'phoenix',event:'heartbeat',payload:{},ref:'2',join_ref:null});
    await h.timers.advance(20000);assert.equal(ws.readyState,3);assert.equal(h.fallbacks(),1);h.rt.stop();
  });
  it('accepts heartbeat acknowledgement and stays connected',async()=>{
    const h=channel();const ws=await h.open();ws.hint();await h.timers.advance(20000);ws.frame('phx_reply',{status:'ok'},'phoenix','2');await h.timers.advance(20000);
    assert.equal(ws.readyState,1);assert.equal(ws.sent.at(-1)?.ref,'3');h.rt.stop();
  });
  it('rejoins with renewed authentication without sending a mutation or a broadcast',async()=>{
    const h=channel();const ws=await h.open();ws.hint();h.setToken('jwt-2');await h.timers.advance(20000);assert.equal(ws.readyState,3);assert.equal(h.fallbacks(),1);
    await h.timers.advance(5000);const next=h.sockets[1]!;next.open();assert.equal((next.sent[0]?.payload as {access_token:string}).access_token,'jwt-2');
    assert.ok([...ws.sent,...next.sent].every(m=>['phx_join','heartbeat'].includes(String(m.event))));h.rt.stop();
  });
  it('does not open a socket if stopped while identity is being fetched',async()=>{
    const timers=new ManualTimers();let resolve!:(id:string)=>void;let sockets=0;
    const rt=new LobbyRealtime({url:'https://project.example',publicKey:'key',code,identify:()=>new Promise(r=>{resolve=r;}),accessToken:async()=> 'jwt',onHint:()=>{},onFallback:()=>{},timers,socketFactory:()=>{sockets++;return new FakeSocket() as unknown as WebSocket;}});
    rt.start();rt.stop();resolve(uid);await flush();assert.equal(sockets,0);assert.equal(timers.pending,0);
  });
});

describe('MP-04b bounded lobby polling',()=>{
  it('only reduces polling for a proven channel and idle lobby',()=>{
    assert.equal(lobbyPollDelay(false,true),1500);assert.equal(lobbyPollDelay(true,false),1500);assert.equal(lobbyPollDelay(true,true),3000);
  });
  it('coalesces repeated hints into one read',async()=>{
    const timers=new ManualTimers();let reads=0;const p=new LobbyPoller(async()=>{reads++;},()=>3000,timers);p.start();await flush();
    p.wake();p.wake();await timers.advance(249);assert.equal(reads,1);p.wake();await timers.advance(1);assert.equal(reads,2);await timers.advance(2999);assert.equal(reads,2);await timers.advance(1);assert.equal(reads,3);p.stop();assert.equal(timers.pending,0);
  });
  it('never overlaps reads and retains one wake while a read is pending',async()=>{
    const timers=new ManualTimers();let reads=0;let release!:()=>void;
    const p=new LobbyPoller(()=>{reads++;return new Promise<void>(r=>{release=r;});},()=>1500,timers);p.start();p.wake();p.wake();await timers.advance(3000);assert.equal(reads,1);
    release();await flush();await timers.advance(250);assert.equal(reads,2);p.stop();release();await flush();assert.equal(timers.pending,0);
  });
  it('keeps fallback polling after an unsuccessful read',async()=>{
    const timers=new ManualTimers();let reads=0;const p=new LobbyPoller(async()=>{reads++;throw Error('offline');},()=>1500,timers);p.start();await timers.advance(1500);assert.equal(reads,2);p.stop();
  });
});

describe('MP-04b integration with the existing validated RPC',()=>{
  const room:NonNullable<Reply['room']>={code,host:uid,players:[{id:uid,name:'A',ftp:200,trainer:'simulator',ready:true},{id:peer,name:'B',ftp:210,trainer:'simulator',ready:true}],settings:{game:'sprint8',duration:5,simulator:true},startsAt:null};
  it('uses hints only for fresh reads, returns to fast polling on countdown and closes on stop',async()=>{
    const timers=new ManualTimers(), sockets:FakeSocket[]=[], received:Reply[]=[], commands:string[]=[];let current=room;
    const fetcher:typeof fetch=async(_input,init)=>{
      commands.push(JSON.parse(String(init?.body)).p_command.type);
      return {ok:true,json:async()=>({room:current,now:1_800_000_000_000+commands.length})} as Response;
    };
    const backend=new SupabaseLobby({url:'https://project.example',publicKey:'key',game:'sprint8',accessToken:async()=> 'jwt',onWatchError:e=>{throw e;},fetcher,
      realtime:{identify:async()=>uid,timers,socketFactory:()=>{const ws=new FakeSocket();sockets.push(ws);return ws as unknown as WebSocket;}}});
    const off=backend.watch(code,r=>{received.push(r);});await flush();const ws=sockets[0]!;ws.open();ws.ack();assert.equal(commands.length,1);
    ws.frame('broadcast',{event:'room_changed',type:'broadcast',payload:{v:1,room:{startsAt:999}}});assert.equal(received.at(-1)?.room?.startsAt,null);await timers.advance(250);assert.equal(commands.length,2);assert.equal(received.at(-1)?.room?.startsAt,null);
    await timers.advance(2999);assert.equal(commands.length,2);await timers.advance(1);assert.equal(commands.length,3);
    current={...room,startsAt:1_800_000_008_000};ws.hint();await timers.advance(250);assert.equal(received.at(-1)?.room?.startsAt,current.startsAt);assert.equal(commands.length,4);
    await timers.advance(1500);assert.equal(commands.length,5);assert.ok(commands.every(c=>c==='read'));off();assert.equal(ws.readyState,3);assert.equal(timers.pending,0);
  });
  it('uses existing fast polling if private channel fails after a valid hint',async()=>{
    const timers=new ManualTimers();let reads=0;const ws=new FakeSocket();
    const fetcher:typeof fetch=async()=>({ok:true,json:async()=>({room,now:1_800_000_000_000+(++reads)})}) as Response;
    const backend=new SupabaseLobby({url:'https://project.example',publicKey:'key',game:'sprint8',accessToken:async()=> 'jwt',onWatchError:()=>{},fetcher,
      realtime:{identify:async()=>uid,timers,socketFactory:()=>ws as unknown as WebSocket}});
    const off=backend.watch(code,()=>{});await flush();ws.open();ws.ack();ws.hint();await timers.advance(250);assert.equal(reads,2);ws.close();await timers.advance(250);assert.equal(reads,3);await timers.advance(1500);assert.equal(reads,4);off();assert.equal(timers.pending,0);
  });
  it('does not deliver an RPC reply after watch is stopped',async()=>{
    const timers=new ManualTimers();let release!:(r:Response)=>void;let delivered=0;const ws=new FakeSocket();
    const fetcher:typeof fetch=()=>new Promise(r=>{release=r;});
    const backend=new SupabaseLobby({url:'https://project.example',publicKey:'key',game:'sprint8',accessToken:async()=> 'jwt',onWatchError:()=>{},fetcher,
      realtime:{identify:async()=>uid,timers,socketFactory:()=>ws as unknown as WebSocket}});
    const off=backend.watch(code,()=>{delivered++;});await flush();off();release({ok:true,json:async()=>({room,now:1_800_000_000_000})} as Response);await flush();assert.equal(delivered,0);assert.equal(timers.pending,0);
  });
});
