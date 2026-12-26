export type Difficulty = 'Easy'|'Normal'|'Hard';
export const levels = {Easy:{min:10,max:40,warning:15,reward:10,period:35},Normal:{min:10,max:30,warning:10,reward:15,period:22},Hard:{min:15,max:25,warning:5,reward:20,period:12}} as const;
export interface ChaseState { elapsed:number; gap:number; warning:number; score:number; outcome:'running'|'won'|'lost' }
export function initial():ChaseState {return {elapsed:0,gap:20,warning:0,score:0,outcome:'running'};}
export function zone(diff:Difficulty,elapsed:number,survival:boolean){const l=levels[diff];const shrink=survival?Math.min((l.max-l.min-4)/2,Math.floor(elapsed/60)):0;return {min:l.min+shrink,max:l.max-shrink};}
// Both speeds are inputs: a remote rider can replace the AI without changing the scoring model.
export function advance(s:ChaseState,dt:number,follower:number,target:number,diff:Difficulty,duration:number):ChaseState {
 if(s.outcome!=='running')return s;
 const step=Math.max(0,Math.min(dt,duration-s.elapsed));const elapsed=s.elapsed+step;const gap=s.gap+(target-follower)/3.6*step;const z=zone(diff,elapsed,!Number.isFinite(duration));const inside=gap>=z.min&&gap<=z.max;const warning=inside?0:s.warning+step;
 return {elapsed,gap,warning,score:s.score+(inside?step*levels[diff].reward:0),outcome:warning>=levels[diff].warning?'lost':elapsed>=duration?'won':'running'};
}
export function targetSpeed(ftp:number,diff:Difficulty,elapsed:number,survival:boolean){const l=levels[diff];const base=25*Math.cbrt(Math.max(50,ftp)/200)*(diff==='Easy'?.9:diff==='Hard'?1.08:1);return base+Math.sin(elapsed*2*Math.PI/Math.max(6,l.period-(survival?elapsed/90:0)))*(diff==='Easy'?2:diff==='Hard'?5:3)+(survival?Math.min(8,elapsed/120):0);}
