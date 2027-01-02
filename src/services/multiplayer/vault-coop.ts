import type { VaultDifficulty, VaultPhase } from '../../games/vault/preview-model';
import type { VaultVersusOutcome } from '../../games/vault/versus-model';
export interface CoopInput { power:number|null; cadence:number|null; choice:VaultDifficulty|null; stop:boolean }
export interface CoopPlayer extends CoopInput { at:number }
export interface CoopState { phase:VaultPhase; remaining:number; round:number; difficulty:VaultDifficulty; opening:number; alarms:number; money:number; target:number|null; step:number; steps:number; progress:number; paused:boolean; scores?:[number,number]; versusOutcome?:VaultVersusOutcome|null }
export interface CoopReply { now:number; players:Record<string,CoopPlayer>; state:CoopState|null }
export type CoopExchange=(code:string,start:number,input:CoopInput,state:CoopState|null)=>Promise<CoopReply>;
export function localCoop(id:string,host:string):CoopExchange { return async(code,start,input,state)=>navigator.locks.request(`gtb-coop:${code}:${start}`,()=>{const key=`gtb-coop:${code}:${start}`;const r:CoopReply=JSON.parse(localStorage.getItem(key)??'{"players":{},"state":null,"now":0}');r.now=Date.now();r.players[id]={...input,at:r.now};if(id===host&&state)r.state=state;localStorage.setItem(key,JSON.stringify(r));return r;}); }
export function agreedChoice(a:VaultDifficulty|null,b:VaultDifficulty|null,current:VaultDifficulty):VaultDifficulty{return a!==null&&a===b?a:current;}

