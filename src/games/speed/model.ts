export type Difficulty = 'Easy'|'Normal'|'Hard';
export const levels = {Easy:{factor:.85,warning:15,reward:10,increment:.5},Normal:{factor:1,warning:10,reward:15,increment:.75},Hard:{factor:1.1,warning:5,reward:20,increment:1}} as const;
export interface SpeedState {elapsed:number; warning:number; score:number; outcome:'running'|'won'|'lost'}
export interface SpeedConfig {ftp:number; diff:Difficulty; duration:number}
export function initial():SpeedState {return {elapsed:0,warning:0,score:0,outcome:'running'};}
export function minimum(c:SpeedConfig,elapsed:number):number {const l=levels[c.diff];return Math.round((25*Math.cbrt(Math.max(50,c.ftp)/200)*l.factor+Math.floor(elapsed/60)*l.increment)*10)/10;}
// Pure per-rider state: a future authoritative match can advance two riders with the same clock.
export function advance(s:SpeedState,dt:number,speed:number,c:SpeedConfig):SpeedState {
 if(s.outcome!=='running'||!Number.isFinite(dt)||dt<=0)return s;
 let next={...s}; const l=levels[c.diff];
 while(dt>1e-8&&next.outcome==='running') {
  const step=Math.min(dt,c.duration-next.elapsed,60-next.elapsed%60);
  if(step<=0){next.outcome='won';break;}
  const good=Number.isFinite(speed)&&speed>=minimum(c,next.elapsed);
  const used=good?step:Math.min(step,Math.max(0,l.warning-next.warning));
  next.elapsed+=used;dt-=used;
  next.warning=good?Math.max(0,next.warning-used):next.warning+used;
  if(good)next.score+=used*l.reward;
  if(next.warning>=l.warning)next.outcome='lost';else if(next.elapsed>=c.duration)next.outcome='won';
 }
 return next;
}
export function advancePair(states:readonly [SpeedState,SpeedState],dt:number,speeds:readonly [number,number],configs:readonly [SpeedConfig,SpeedConfig]):[SpeedState,SpeedState] {return [advance(states[0],dt,speeds[0],configs[0]),advance(states[1],dt,speeds[1],configs[1])];}
