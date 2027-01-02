import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {mountCoop} from '../../src/ui/multiplayer-vault';
import type {Room} from '../../src/services/multiplayer/lobby';
import type {CoopExchange,CoopInput,CoopReply,CoopState} from '../../src/services/multiplayer/vault-coop';
import type {ControlLeaseHandle} from '../../src/types/game';
import type {MatchSample} from '../../src/services/multiplayer/sprint-match';
import {MatchRejectedError} from '../../src/services/multiplayer/match-rejection';

const room:Room={code:'ABC123',host:'b',startsAt:10000,settings:{game:'vault-versus',duration:5,simulator:true,hostRole:'guard'},players:[
 {id:'a',name:'A',ftp:200,trainer:'simulator',ready:true,rider:'az-female'},
 {id:'b',name:'B',ftp:300,trainer:'simulator',ready:true,rider:'psv-male'},
]};
const cleanups:(()=>void)[]=[];
function lease(){
 let active=true;const release=vi.fn(()=>{active=false;});
 const handle:ControlLeaseHandle={get active(){return active;},release,setSimulation:vi.fn(),setTargetPower:vi.fn(),touch:vi.fn()};
 return {handle,release};
}
function relay(){
 const shared:CoopReply={now:Date.now(),players:{},state:null};
 const calls:{id:string,input:CoopInput,state:CoopState|null}[]=[];
 const exchange=(id:string):CoopExchange=>async(_code,_start,input,state)=>{
   calls.push({id,input:{...input},state:state?{...state}:null});
   shared.now=Date.now();
   shared.players[id]={...input,at:shared.now};
   if(id===room.host&&state)shared.state=state;
   return structuredClone(shared);
 };
 return {shared,calls,exchange};
}
function mount(id:string,exchange:CoopExchange,sample:()=>MatchSample|null=()=>({power:id==='a'?200:300,cadence:85,speed:30}),chosenRoom:Room=room){
 const body=document.createElement('div'),l=lease();
 const cleanup=mountCoop(body,chosenRoom,id,exchange,sample,l.handle);cleanups.push(cleanup);
 return {body,l,cleanup,stop:()=>body.querySelector<HTMLButtonElement>('.mp-vault-stop')!.click()};
}

beforeEach(()=>{
 vi.useFakeTimers({toFake:['setTimeout','clearTimeout','performance','Date']});vi.setSystemTime(10000);
 vi.stubGlobal('requestAnimationFrame',vi.fn(()=>1));vi.stubGlobal('cancelAnimationFrame',vi.fn());
});
afterEach(()=>{
 for(const f of cleanups.splice(0))f();
 vi.clearAllTimers();vi.useRealTimers();vi.unstubAllGlobals();
});

describe('MP-08 mounted 1v1 vault UI',()=>{
 it('runs two clients through roles and a common completed result without duplicate stop',async()=>{
   const r=relay(),guest=mount('a',r.exchange('a')),host=mount('b',r.exchange('b'));
   await vi.advanceTimersByTimeAsync(38000);
   expect(r.shared.state?.phase).toBe('vault');
   expect(guest.body.textContent).toContain('A · KRAKER');expect(host.body.textContent).toContain('B · BEWAKER');
   await vi.advanceTimersByTimeAsync(120000);
   expect(r.shared.state?.round).toBe(2);
   expect(guest.body.textContent).toContain('A · BEWAKER');expect(host.body.textContent).toContain('B · KRAKER');
   await vi.advanceTimersByTimeAsync(120000);
   expect(r.shared.state?.phase).toBe('finished');expect(r.shared.state?.versusOutcome).toBe('completed');
   expect(guest.body.textContent).toContain('Gelijkspel');expect(host.body.textContent).toContain('Gelijkspel');
   expect(guest.l.release).toHaveBeenCalledTimes(1);expect(host.l.release).toHaveBeenCalledTimes(1);
   const count=r.calls.length;guest.cleanup();host.cleanup();await vi.advanceTimersByTimeAsync(1000);
   expect(r.calls).toHaveLength(count);
 },20000);
 it('continues the real UI clock without reward or door movement during a missing host measurement',async()=>{
   const r=relay();let missing=false;
   const guest=mount('a',r.exchange('a')),host=mount('b',r.exchange('b'),()=>missing?null:{power:300,cadence:85,speed:30});
   await vi.advanceTimersByTimeAsync(38000);
   const before=structuredClone(r.shared.state!);
   missing=true;
   await vi.advanceTimersByTimeAsync(1000);
   expect(r.shared.state?.remaining).toBeCloseTo(before.remaining-1);
   expect(r.shared.state?.opening).toBe(before.opening);
   expect(r.shared.state?.scores).toEqual(before.scores);
   expect(r.shared.state?.paused).toBe(false);
   expect(host.body.textContent).toContain('MEETGEGEVENS ONTBREKEN');
   expect(guest.body.textContent).not.toContain('GEPAUZEERD');
   missing=false;
   await vi.advanceTimersByTimeAsync(1000);
   expect(r.shared.state?.money).toBeGreaterThan(before.money);
 });
 it('preserves the mounted co-op role-specific trainer modes and MP-07 stop result',async()=>{
   const r=relay();
   const coopRoom:Room={...room,settings:{...room.settings,game:'vault-coop',hostRole:'cadence'}};
   const guest=mount('a',r.exchange('a'),()=>({power:150,cadence:80,speed:30}),coopRoom);
   const host=mount('b',r.exchange('b'),()=>({power:100,cadence:80,speed:30}),coopRoom);
   await vi.advanceTimersByTimeAsync(1000);
   expect(guest.l.handle.setSimulation).toHaveBeenCalledWith(0);
   expect(host.l.handle.setTargetPower).toHaveBeenCalled();
   expect(r.shared.state?.phase).toBe('warmup');
   expect(r.shared.state?.versusOutcome).toBeUndefined();
   guest.stop();await vi.advanceTimersByTimeAsync(1250);
   expect(r.shared.state?.phase).toBe('finished');
   expect(r.shared.state?.versusOutcome).toBeUndefined();
   expect(host.body.textContent).toContain('Samen verdiend');
   expect(guest.body.textContent).toContain('Samen verdiend');
   expect(guest.l.release).toHaveBeenCalledTimes(1);expect(host.l.release).toHaveBeenCalledTimes(1);
 });
 for(const id of ['a','b']){
  it('aborts both clients without a winner when '+id+' stops',async()=>{
    const r=relay(),guest=mount('a',r.exchange('a')),host=mount('b',r.exchange('b'));await vi.advanceTimersByTimeAsync(1000);
    const stopper=id==='a'?guest:host;const after=r.calls.length;stopper.stop();
    expect(stopper.l.release).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1250);
    expect(r.shared.state?.versusOutcome).toBe('aborted');
    for(const x of [guest,host]){
      expect(x.body.textContent).toContain('geen officiële wedstrijduitslag');expect(x.body.textContent).not.toContain('Hoogste buit');
      expect(x.l.release).toHaveBeenCalledTimes(1);
    }
    expect(r.calls.slice(after).filter(c=>c.id===id).every(c=>c.input.stop&&c.input.power===null&&c.input.cadence===null)).toBe(true);
    const n=r.calls.length;guest.cleanup();host.cleanup();await vi.advanceTimersByTimeAsync(1000);expect(r.calls).toHaveLength(n);
  });
 }
 it('releases immediately and stops retrying after an unconfirmed stop window',async()=>{
   const r=relay();const input:CoopInput[]=[];
   const exchange:CoopExchange=async(...args)=>{input.push(args[2]);if(args[2].stop)throw Error('offline');return r.exchange('a')(...args);};
   const guest=mount('a',exchange);await vi.advanceTimersByTimeAsync(500);const i=input.length;guest.stop();
   expect(guest.l.release).toHaveBeenCalledTimes(1);await vi.advanceTimersByTimeAsync(5500);
   expect(guest.body.textContent).toContain('geen bevestigd gezamenlijk eindresultaat');
   expect(input.slice(i).every(x=>x.stop&&x.power===null&&x.cadence===null)).toBe(true);const n=input.length;
   guest.cleanup();await vi.advanceTimersByTimeAsync(3000);expect(input).toHaveLength(n);
 });
 it('treats a definitive server rejection as terminal, not a local victory',async()=>{
   const exchange=vi.fn<CoopExchange>(async()=>{throw new MatchRejectedError('coop');});
   const guest=mount('a',exchange);await vi.advanceTimersByTimeAsync(1000);
   expect(guest.l.release).toHaveBeenCalledTimes(1);expect(guest.body.textContent).toContain('AFGEBROKEN');
   expect(guest.body.textContent).not.toContain('Hoogste buit');const n=exchange.mock.calls.length;guest.cleanup();
   await vi.advanceTimersByTimeAsync(1000);expect(exchange).toHaveBeenCalledTimes(n);
 });
});

