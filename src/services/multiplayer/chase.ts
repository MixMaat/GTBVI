import type { Room } from './lobby';
export const BOOST_DURATION_SECONDS = 5;
export type Boost = 'adrenaline'|'smoke'|'siren'|'roadblock';
export interface ChaseInput { power:number|null; cadence:number|null; activate:Boost|null; serial:number; stop:boolean }
export interface ChasePlayer extends ChaseInput { at:number }
export interface ChaseState { gap:number; elapsed:number; winner:'fugitive'|'police'|null; aborted:boolean; endedAt:number|null; boosts:Record<string,{charge:number; earned:number; until:number; effect:Boost|null; serial:number; held:boolean}> }
export interface ChaseReply { now:number; players:Record<string,ChasePlayer>; state:ChaseState|null }
export type ChaseExchange=(code:string,start:number,input:ChaseInput,state:ChaseState|null)=>Promise<ChaseReply>;
export const initialChase=():ChaseState=>({gap:70,elapsed:0,winner:null,aborted:false,endedAt:null,boosts:{}});
export function chaseRole(room:Room,id:string):'fugitive'|'police' {const role=room.settings.chaseRole??'fugitive';return id===room.host?role:role==='fugitive'?'police':'fugitive';}
export function advanceChase(old:ChaseState,room:Room,players:Record<string,ChasePlayer>,now:number,dt:number):ChaseState {
 const s=structuredClone(old), t=(now-room.startsAt!)/1000-37;
 if(s.aborted||s.winner)return s;
 const f=room.players.find(p=>chaseRole(room,p.id)==='fugitive')!, p=room.players.find(x=>x.id!==f.id)!;
 if(room.players.some(x=>players[x.id]?.stop || (now-room.startsAt!>15000 && (!players[x.id]||now-players[x.id]!.at>10000)))){s.aborted=true;return s;}
 if(t<0)return s;
 const step=Math.max(0,Math.min(dt,1,t-s.elapsed,room.settings.duration*60-s.elapsed));s.elapsed=Math.max(s.elapsed,Math.min(t,room.settings.duration*60));
 const speed=(id:string,ftp:number)=>Math.max(0,Math.min(3,(players[id]?.power??0)/ftp))*10;
 let fs=speed(f.id,f.ftp),ps=speed(p.id,p.ftp);
 if(room.settings.arcade){for(const x of [f,p]){const a=players[x.id];const b=s.boosts[x.id]??={charge:0,earned:-60,until:0,effect:null,serial:0,held:false};if(!b.held&&t-b.earned>=60){b.charge=(a?.power??0)>=1.1*x.ftp?b.charge+step:0;if(b.charge>=10){b.held=true;b.earned=t;b.charge=0;}}if(a&&a.serial>b.serial){b.serial=a.serial;const allowed=x.id===f.id?['adrenaline','smoke']:['adrenaline','siren','roadblock'];if(b.held&&a.activate&&allowed.includes(a.activate)&&!Object.values(s.boosts).some(v=>v.until>t)){b.held=false;b.effect=a.activate;b.until=t+BOOST_DURATION_SECONDS;}}if(b.until>t){if(b.effect==='smoke')ps*=.9;else if(b.effect==='roadblock')fs*=.9;else if(x.id===f.id)fs*=1.1;else ps*=1.1;}}}
 s.gap=Math.max(0,s.gap+(fs-ps)*step);if(s.gap===0||t>=room.settings.duration*60){s.winner=s.gap===0?'police':'fugitive';s.endedAt=now;}return s;
}
export function localChase(id:string,host:string):ChaseExchange{return async(code,start,input,state)=>navigator.locks.request(`gtb-chase:${code}:${start}`,()=>{const key=`gtb-chase:${code}:${start}`;const r:ChaseReply=JSON.parse(localStorage.getItem(key)??'{"players":{},"state":null,"now":0}');r.now=Date.now();r.players[id]={...input,at:r.now};if(id===host&&state)r.state=state;localStorage.setItem(key,JSON.stringify(r));return r;});}
