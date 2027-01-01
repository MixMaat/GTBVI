import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { MatchHintOrder, matchTopic, MATCH_STATUS_POLL_MS } from '../../src/services/multiplayer/match-realtime';
import { LobbyRealtime, lobbyTopic } from '../../src/services/multiplayer/lobby-realtime';
import type { LobbyTimers } from '../../src/services/multiplayer/lobby-poller';
import { SupabaseLobby } from '../../src/services/multiplayer/online';
import { mountOnlineMatch } from '../../src/ui/online-match-safety';
import type { Room, Reply } from '../../src/services/multiplayer/lobby';
import type { ControlLeaseHandle } from '../../src/types/game';
const uid='12345678-1234-1234-1234-123456789abc', peer='22222222-2222-2222-2222-222222222222';
const code='MP04C1', start=1800000000000, topic=matchTopic(code,start,uid);
const room:Room={code,host:uid,settings:{game:'vault-coop',duration:5,simulator:true,hostRole:'power'},startsAt:start,players:[{id:uid,name:'A',ftp:200,trainer:'real',ready:true},{id:peer,name:'B',ftp:220,trainer:'real',ready:true}]};
const valid=():Reply=>({room:structuredClone(room),now:start+10});
const flush=async()=>{for(let i=0;i<30;i++)await Promise.resolve();};
function deferred<T>(){let resolve!:(v:T)=>void;const promise=new Promise<T>(r=>{resolve=r;});return {promise,resolve};}
class Timers implements LobbyTimers {
  now=0; private id=0; private jobs=new Map<number,{at:number;period:number;fn:()=>void}>();
  private add(fn:()=>void,ms:number,period:number){const id=++this.id;this.jobs.set(id,{at:this.now+ms,period,fn});return ()=>{this.jobs.delete(id);};}
  after(fn:()=>void,ms:number){return this.add(fn,ms,0);}
  every(fn:()=>void,ms:number){return this.add(fn,ms,ms);}
  get pending(){return this.jobs.size;}
  async advance(ms:number){const end=this.now+ms;await flush();for(;;){const next=[...this.jobs.entries()].sort((a,b)=>a[1].at-b[1].at)[0];if(!next||next[1].at>end)break;const [id,j]=next;this.now=j.at;if(j.period)j.at+=j.period;else this.jobs.delete(id);j.fn();await flush();}this.now=end;await flush();}
}
class Socket {
  readyState=0; onopen:(()=>void)|null=null; onclose:(()=>void)|null=null; onerror:(()=>void)|null=null;
  onmessage:((event:{data:unknown})=>void)|null=null;
  sent:Record<string,unknown>[]=[];
  send(text:string){this.sent.push(JSON.parse(text));}
  close(){this.readyState=3;this.onclose?.();}
  frame(event:string,payload:unknown,target=topic,ref:string|null=null){this.onmessage?.({data:JSON.stringify({event,payload,topic:target,ref})});}
  open(){this.readyState=1;this.onopen?.();this.frame('phx_reply',{status:'ok'},topic,'1');}
  hint(revision:string, s=start, target=topic){this.frame('broadcast',{type:'broadcast',event:'match_changed',payload:{v:1,start:s,revision}},target);}
}
function channel(){const timers=new Timers(),sockets:Socket[]=[];let hints=0,joined=0,fallback=0;
  const rt=new LobbyRealtime({url:'https://example.test',publicKey:'key',code,matchStart:start,identify:async()=>uid,accessToken:async()=> 'jwt',timers,socketFactory:()=>{const s=new Socket();sockets.push(s);return s as unknown as WebSocket;},onHint:()=>{hints++;},onJoined:()=>{joined++;},onFallback:()=>{fallback++;}});
  return {rt,timers,sockets,hints:()=>hints,joined:()=>joined,fallback:()=>fallback,async open(){rt.start();await flush();const ws=sockets.at(-1)!;ws.open();return ws;}};
}
describe('MP-04c match identity and ordered hints',()=>{
  it('scopes a private topic to a room, start and member',()=>{
    assert.equal(topic,`realtime:gtbvi:match:v1:${code}:${start}:${uid}`);
    assert.notEqual(topic,matchTopic(code,start+1,uid));assert.notEqual(topic,matchTopic(code,start,peer));
    assert.throws(()=>matchTopic(code,0,uid));assert.throws(()=>matchTopic(code,NaN,uid));assert.throws(()=>matchTopic(code,start,'wrong'));assert.throws(()=>matchTopic('bad',start,uid));
  });
  it('filters duplicate and out of order revisions without assuming gapless delivery',()=>{
    const o=new MatchHintOrder(start),p=(revision:string)=>({v:1,start,revision});
    assert.ok(o.accept(p('12')));assert.equal(o.accept(p('12')),false);assert.equal(o.accept(p('11')),false);assert.ok(o.accept(p('20')));
  });
  it('rejects invalid payloads, wrong matches and numbers outside bigint range',()=>{
    const o=new MatchHintOrder(start);
    for(const p of [null,[],{v:2,start,revision:'1'},{v:1,start:start+1,revision:'1'},{v:1,start,revision:1},{v:1,start,revision:'0'},{v:1,start,revision:'01'},{v:1,start,revision:'9223372036854775808'}])assert.equal(o.accept(p),false);
    assert.ok(o.accept({v:1,start,revision:'9007199254740993'}));assert.ok(o.accept({v:1,start,revision:'9223372036854775807'}));
  });
  it('uses the existing private receive-only transport and wakes on joining',async()=>{
    const c=channel();try{const ws=await c.open();assert.equal(c.joined(),1);assert.equal(ws.sent[0]?.topic,topic);
      assert.equal((ws.sent[0]?.payload as {config:{private:boolean}}).config.private,true);
      ws.hint('1');ws.hint('1');ws.hint('3',start+1);ws.hint('4',start,lobbyTopic(code,uid));
      ws.frame('broadcast',{type:'broadcast',event:'room_changed',payload:{v:1}});ws.hint('2');assert.equal(c.hints(),2);assert.equal(ws.sent.length,1);
    }finally{c.rt.stop();}assert.equal(c.timers.pending,0);
  });
  it('preserves revision order across reconnection and discards frames from an old socket',async()=>{
    const c=channel();try{const old=await c.open();old.hint('20');const handler=old.onmessage;old.close();assert.equal(c.fallback(),1);
      await c.timers.advance(5000);const next=c.sockets.at(-1)!;assert.notEqual(next,old);next.open();assert.equal(c.joined(),2);
      handler?.({data:JSON.stringify({topic,event:'broadcast',payload:{type:'broadcast',event:'match_changed',payload:{v:1,start,revision:'999'}}})});
      next.hint('19');next.hint('21');assert.equal(c.hints(),2);
    }finally{c.rt.stop();}
  });
});
function backend() {
  const timers=new Timers(), sockets:Socket[]=[], commands:unknown[]=[];let result:()=>Promise<Response>=async()=>new Response(JSON.stringify(valid()));
  const b=new SupabaseLobby({url:'https://example.test',publicKey:'key',accessToken:async()=> 'jwt',game:'vault-coop',onWatchError:()=>{},
    fetcher:async(_url,init)=>{commands.push(JSON.parse(String(init?.body)));return result();},
    realtime:{identify:async()=>uid,timers,socketFactory:()=>{const s=new Socket();sockets.push(s);return s as unknown as WebSocket;}}});
  return {b,timers,sockets,commands,respond:(r:()=>Promise<Response>)=>{result=r;}};
}
describe('MP-04c authoritative status watcher',()=>{
  it('reads the current room, rechecks on join and coalesces multiple hints',async()=>{
    const h=backend(),seen:Reply[]=[];const off=h.b.watchMatch(code,start,r=>seen.push(r));
    try{await flush();assert.equal(seen.length,1);const ws=h.sockets[0]!;ws.open();await h.timers.advance(250);assert.equal(seen.length,2);
      ws.hint('1');ws.hint('2');ws.hint('3');await h.timers.advance(250);assert.equal(seen.length,3);
      assert.deepEqual(h.commands,Array(3).fill({p_version:1,p_code:code,p_game:'vault-coop',p_command:{type:'read'}}));
      assert.equal(h.b.sessionSnapshot(code),null);assert.equal(h.b.clockReading(code),null);
    }finally{off();}assert.equal(h.timers.pending,0);
  });
  it('falls back to periodic validated reads even if no websocket is opened',async()=>{
    const h=backend(),seen:Reply[]=[];const off=h.b.watchMatch(code,start,r=>seen.push(r));
    try{await flush();assert.equal(seen.length,1);await h.timers.advance(MATCH_STATUS_POLL_MS);assert.equal(seen.length,2);}finally{off();}
  });
  it('passes authoritative rejection to the watcher but not to the existing readMatch path',async()=>{
    const h=backend(),seen:Reply[]=[];const error:Reply={room:null,now:start+10,error:'Je bent geen deelnemer.'};
    h.respond(async()=>new Response(JSON.stringify(error)));const off=h.b.watchMatch(code,start,r=>seen.push(r));
    try{await flush();assert.deepEqual(seen,[error]);await assert.rejects(h.b.readMatch(code),/deelnemer/);}finally{off();}
  });
  it('never treats transport failure as a room rejection; retries with polling',async()=>{
    const h=backend(),seen:Reply[]=[];h.respond(async()=>new Response('',{status:503}));const off=h.b.watchMatch(code,start,r=>seen.push(r));
    try{await flush();assert.equal(seen.length,0);h.respond(async()=>new Response(JSON.stringify(valid())));await h.timers.advance(MATCH_STATUS_POLL_MS);assert.equal(seen.length,1);}finally{off();}
  });
  it('does not deliver malformed responses or unknown errors as valid status',async()=>{
    const h=backend(),seen:Reply[]=[];h.respond(async()=>new Response(JSON.stringify({room:null,now:0,error:'Unexpected'})));const off=h.b.watchMatch(code,start,r=>seen.push(r));
    try{await flush();assert.equal(seen.length,0);h.respond(async()=>new Response(JSON.stringify({room:null,now:'bad'})));await h.timers.advance(MATCH_STATUS_POLL_MS);assert.equal(seen.length,0);}finally{off();}
  });
  it('does not overlap pending reads or deliver a delayed response after stopping',async()=>{
    const h=backend(),seen:Reply[]=[],d=deferred<Response>();h.respond(()=>d.promise);const off=h.b.watchMatch(code,start,r=>seen.push(r));
    try{await flush();const ws=h.sockets[0]!;ws.open();ws.hint('1');await h.timers.advance(MATCH_STATUS_POLL_MS);assert.equal(h.commands.length,1);off();d.resolve(new Response(JSON.stringify(valid())));await flush();assert.equal(seen.length,0);}finally{off();}assert.equal(h.timers.pending,0);
  });
});
function mounted(){const doc=Object.assign(new EventTarget(),{hidden:false}),win=new EventTarget();let active=true,releases=0,commands=0,unsub=0,cleanup=0,aborts=0;
  const lease:ControlLeaseHandle={get active(){return active;},release(){active=false;releases++;},touch(){},setTargetPower(){commands++;},setSimulation(){commands++;}};
  let notify:(r:Reply)=>void=()=>{};let protectedLease:ControlLeaseHandle|null=null;
  const stop=mountOnlineMatch({room,id:uid,trainer:()=> 'real',read:async()=>valid(),environment:{document:doc,window:win},notify:()=>{},onAbort:()=>{aborts++;},watchStatus:fn=>{notify=fn;return ()=>{unsub++;};}},s=>{protectedLease=s.attachLease(lease);return ()=>{cleanup++;};});
  return {stop,win,send:(r:Reply)=>notify(r),releases:()=>releases,commands:()=>commands,cleanup:()=>cleanup,aborts:()=>aborts,unsub:()=>unsub,lease:()=>protectedLease!};
}
describe('MP-04c safety integration',()=>{
  it('keeps the existing local lease for an unchanged room and releases on a server reset',async()=>{
    const h=mounted();try{await flush();h.send(valid());assert.equal(h.releases(),0);h.lease().setTargetPower(100);assert.equal(h.commands(),1);
      const changed=valid();changed.room!.startsAt=null;h.send(changed);assert.equal(h.releases(),1);assert.equal(h.cleanup(),1);assert.equal(h.aborts(),1);assert.equal(h.unsub(),1);
      h.send(valid());h.lease().setTargetPower(200);assert.equal(h.commands(),1);assert.equal(h.lease().active,false);
    }finally{h.stop();}
  });
  it('ignores callbacks after normal completion or teardown',async()=>{
    const h=mounted();try{await flush();h.lease().release();h.send({room:null,now:start+1});assert.equal(h.aborts(),0);h.stop();h.send({room:null,now:start+1});assert.equal(h.aborts(),0);assert.equal(h.unsub(),1);assert.equal(h.releases(),1);}finally{h.stop();}
  });
  it('unsubscribes on page hide and does not allow stale hints to reactivate',async()=>{
    const h=mounted();try{await flush();h.win.dispatchEvent(new Event('pagehide'));h.send(valid());assert.equal(h.releases(),1);assert.equal(h.aborts(),1);assert.equal(h.unsub(),1);assert.equal(h.lease().active,false);}finally{h.stop();}
  });
});
