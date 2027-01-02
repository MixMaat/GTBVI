import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {mountMultiplayerSprint} from '../../src/ui/multiplayer-sprint';
import {MATCH_SECONDS,sprintEndMs,sprintMatchFinished,type MatchExchange,type MatchPlayer,type MatchSample} from '../../src/services/multiplayer/sprint-match';
import {MatchSafety} from '../../src/services/multiplayer/match-safety';
import {MatchRejectedError} from '../../src/services/multiplayer/match-rejection';
import type {Room} from '../../src/services/multiplayer/lobby';

const start=10_000;
const end=start+MATCH_SECONDS*1000;
const room:Room={code:'ABC123',host:'a',startsAt:start,settings:{game:'sprint8',duration:20,simulator:true},players:[
  {id:'a',name:'A',ftp:200,trainer:'simulator',ready:true,rider:'az-female'},
  {id:'b',name:'B',ftp:300,trainer:'simulator',ready:true,rider:'psv-male'},
]};
const cleanups:(()=>void)[]=[];
let frames:FrameRequestCallback[]=[];
function render(){const pending=frames;frames=[];for(const f of pending)f(performance.now());}
function relay(){
  const rows=new Map<string,MatchPlayer>(); const calls:{id:string,sample:MatchSample}[]=[];
  let active=true;
  const exchange=(id:string):MatchExchange=>async(_code,_start,sample)=>{
    if(!active)throw new MatchRejectedError('sprint');
    calls.push({id,sample});const now=Date.now(),old=rows.get(id),distances=old?.distances.slice()??Array(8).fill(0) as number[];
    // Simulated RPC uses the existing SQL distance formula and capped interval.
    if(old&&now-old.at>=250)for(let i=0;i<8;i++){
      const b=sprintEndMs(start,i+1),a=b-30_000;
      const overlap=Math.max(0,Math.min(now,b)-Math.max(old.at,now-2000,a));
      distances[i]!+=6*old.power/room.players.find(p=>p.id===id)!.ftp*overlap/1000;
    }
    rows.set(id,{...sample,id,at:now,distances});
    return {now,players:[...rows.values()].map(p=>({...p,distances:[...p.distances]}))};
  };
  return {calls,exchange,leave(){active=false;}};
}
function mount(id:string,exchange:MatchExchange,sample:()=>MatchSample|null=()=>({power:id==='a'?400:450,cadence:90,speed:30}),protectedExchange=false,simulator?:()=>HTMLElement,trainer?:()=>string){
  const body=document.createElement('div'),abort=vi.fn(),other=id==='a'?'b':'a';
  const safety=new MatchSafety({code:room.code,start,playerId:id,playerIds:['a','b'],startDelayMs:0,now:()=>performance.now(),trainerReady:()=>true,hidden:()=>false,onTrip:abort});
  const wire=protectedExchange?safety.wrap(exchange,r=>sprintMatchFinished(r,start,id,other)):exchange;
  const cleanup=mountMultiplayerSprint(body,room,id,wire,sample,()=>Date.now(),abort,simulator,undefined,trainer);
  cleanups.push(()=>{cleanup();safety.dispose();});
  return {body,abort,safety,cleanup,payout:()=>body.querySelector<HTMLElement>('.s8-uitbetaling')!};
}
beforeEach(()=>{
  vi.useFakeTimers({toFake:['setTimeout','clearTimeout','performance','Date']});vi.setSystemTime(start);frames=[];
  // Keep the result-store test isolated from the host Node web-storage implementation.
  const saved=new Map<string,string>();
  vi.stubGlobal('localStorage',{get length(){return saved.size;},getItem:(k:string)=>saved.get(k)??null,setItem:(k:string,v:string)=>{saved.set(k,String(v));},clear:()=>saved.clear(),removeItem:(k:string)=>saved.delete(k),key:(n:number)=>[...saved.keys()][n]??null});
  vi.stubGlobal('requestAnimationFrame',(f:FrameRequestCallback)=>{frames.push(f);return frames.length;});vi.stubGlobal('cancelAnimationFrame',vi.fn());
  vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue(null);
});
afterEach(()=>{for(const f of cleanups.splice(0))f();vi.clearAllTimers();vi.useRealTimers();vi.unstubAllGlobals();vi.restoreAllMocks();});

describe('MP-09 mounted Sprint 8 UI',()=>{
  it('runs two clients through all rounds, same mirrored final money, and no RPC after completion',async()=>{
    const r=relay(),a=mount('a',r.exchange('a'),undefined,true),b=mount('b',r.exchange('b'),undefined,true);
    await vi.advanceTimersByTimeAsync(180_500);render();
    expect(a.payout().hidden).toBe(false);expect(a.payout().textContent).toContain('SPRINT 1');
    expect(localStorage.length).toBe(0);
    await vi.advanceTimersByTimeAsync(end-Date.now()+1000);render();
    for(const client of [a,b]){
      expect(client.body.querySelector('.s8-fase-groot')?.textContent).toBe('AFGELOPEN');
      expect(client.body.querySelector('.s8-fase-klein')?.textContent).toBe('Training voltooid.');
      expect(client.payout().querySelector('.s8-uitbetaling-titel')?.textContent).toBe('TRAINING VOLTOOID');
    }
    expect(a.payout().textContent).toContain('GEWONNEN!');expect(b.payout().textContent).toContain('A WINT');
    expect(a.payout().textContent).toContain('$14.200 / $0');expect(b.payout().textContent).toContain('$0 / $14.200');
    expect(a.safety.state).toBe('finished');expect(b.safety.state).toBe('finished');
    expect(localStorage.getItem(`gtbvi.mp.reward.a.${room.code}.${start}.8`)).not.toBeNull();
    const calls=r.calls.length;await vi.advanceTimersByTimeAsync(3000);expect(r.calls).toHaveLength(calls);
  },20000);
  it('does not send fabricated zero watts when the device supplies no or invalid measurement',async()=>{
    let current:MatchSample|null=null;const r=relay(),a=mount('a',r.exchange('a'),()=>current);
    await vi.advanceTimersByTimeAsync(500);expect(r.calls).toHaveLength(0);
    current={power:0,cadence:null,speed:null};await vi.advanceTimersByTimeAsync(500);
    expect(r.calls[0]?.sample.power).toBe(0);
    current={power:NaN,cadence:90,speed:30};const calls=r.calls.length;
    await vi.advanceTimersByTimeAsync(3500);render();expect(r.calls).toHaveLength(calls);
    expect(a.abort).toHaveBeenCalledTimes(1);expect(a.payout().hidden).toBe(true);expect(a.body.textContent).toContain('Geen actuele trainergegevens');
    expect(localStorage.length).toBe(0);
  });
  it('never draws a winner from a locally expired countdown before the server confirms the end',async()=>{
    let ready=false;vi.setSystemTime(end-500);
    const exchange:MatchExchange=async()=>{const now=ready?Date.now():Math.min(end-1,Date.now());return {now,players:[{id:'a',at:now,power:200,cadence:90,speed:30,distances:Array(8).fill(360)},
      {id:'b',at:now,power:200,cadence:90,speed:30,distances:Array(8).fill(360)}]};};
    const a=mount('a',exchange);await vi.advanceTimersByTimeAsync(750);render();
    expect(a.body.querySelector('.s8-fase-groot')?.textContent).toBe('AFGELOPEN');
    expect(a.body.textContent).toContain('Wachten op bevestiging van alle acht sprints');expect(a.payout().hidden).toBe(true);
    ready=true;await vi.advanceTimersByTimeAsync(500);render();expect(a.payout().hidden).toBe(false);expect(a.payout().textContent).toContain('GELIJKSPEL');
  });
  it('existing route teardown ignores an in-flight reply; the partner handles server rejection',async()=>{
    const r=relay();let release:()=>void=()=>{};
    const delayed:MatchExchange=async(...args)=>{await new Promise<void>(resolve=>{release=resolve;});return r.exchange('a')(...args);};
    const a=mount('a',delayed),b=mount('b',r.exchange('b'));
    // The existing lobby TERUG path calls cleanup and then sends leave.
    await vi.advanceTimersByTimeAsync(250);a.cleanup();a.safety.dispose();r.leave();release();await vi.advanceTimersByTimeAsync(1000);render();
    expect(a.payout().hidden).toBe(true);expect(b.payout().hidden).toBe(true);
    expect(b.abort).toHaveBeenCalledTimes(1);expect(b.body.textContent).toContain('Wedstrijd niet meer geldig');
    expect(localStorage.length).toBe(0);expect(r.calls.some(c=>c.id==='a')).toBe(false);
  });
  it('preserves the MP-08 HUD element order and original simulator-only controls',()=>{
    const r=relay(),expected=['gtb-start-countdown','s8-scene','s8-links','s8-tegels','s8-msg','s8-verhaal','s8-tijdlijn'];
    const layout=(body:HTMLElement)=>[...body.querySelector('.s8-race')!.children].map(e=>e.className);
    const a=mount('a',r.exchange('a'),undefined,false,undefined,()=> 'real');
    expect(layout(a.body)).toEqual(expected);
    expect(a.body.querySelectorAll('button, input, details, .s8-radio')).toHaveLength(0);
    expect([...a.body.querySelectorAll('.s8-tegels > *')].map(e=>e.className)).toEqual([...Array(5).fill('s8-tegel'),'s8-tegel s8-speed','s8-uitbetaling']);
    const sim=vi.fn(()=>document.createElement('input'));let trainer='simulator';
    const b=mount('b',r.exchange('b'),undefined,false,sim,()=>trainer);
    expect(layout(b.body)).toEqual([...expected,'s8-radio']);
    expect(sim).toHaveBeenCalledTimes(1);
    expect(b.body.querySelector('.s8-radio > details > summary')?.textContent).toBe('SIMULATORBEDIENING');
    expect(b.body.querySelectorAll('button')).toHaveLength(0);
    render();trainer='none';render();expect(b.body.querySelector<HTMLElement>('.s8-radio')?.hidden).toBe(true);
    trainer='simulator';render();expect(b.body.querySelector<HTMLElement>('.s8-radio')?.hidden).toBe(false);
  });
});
