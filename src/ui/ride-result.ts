import type { GameMetric, GameResult, RideSample } from '../types/game';

export type ResultReason = 'user' | 'finished' | 'error' | 'disconnect';
export interface ResultCardData { title: string; result: GameResult; completed: boolean; reason?: ResultReason; }
const num = (n: number, digits = 0) => new Intl.NumberFormat('nl-NL', { maximumFractionDigits: digits }).format(n);
const time = (s: number) => { const t=Math.max(0,Math.floor(s)); return `${Math.floor(t/3600)?Math.floor(t/3600)+':':''}${String(Math.floor(t/60)%60).padStart(2,'0')}:${String(t%60).padStart(2,'0')}`; };
const keys = (m: GameMetric) => m.name.toLowerCase();
const aliases = { afstand:['afstand','distance'], 'gem. snelheid':['gem. snelheid','gemiddelde snelheid'], 'max snelheid':['max snelheid','max. snelheid'], 'gem. vermogen':['gem. vermogen','gemiddeld vermogen','power'], 'max vermogen':['max vermogen','max. vermogen','maximaal vermogen'], 'gem. cadans':['gem. cadans','gemiddelde cadans','cadence'], 'gem. hartslag':['gem. hartslag','heartRate'.toLowerCase()] } as const;

/** Extra metingen uitsluitend uit de geregistreerde samples, nooit uit een voorspelling. */
export function addRideMetrics(result: GameResult): GameResult {
  const metrics=[...result.metrics]; const samples=result.samples??[];
  const add=(name:keyof typeof aliases,value:number|undefined,unit:string)=>{if(value!==undefined&&Number.isFinite(value)&&!metrics.some(m=>(aliases[name] as readonly string[]).includes(keys(m))))metrics.push({name,value,unit});};
  const series=(key:'power'|'cadence'|'speedKmh'|'heartRate')=>samples.map(s=>s[key]).filter((n):n is number=>typeof n==='number'&&Number.isFinite(n));
  const mean=(v:number[])=>v.length?v.reduce((a,b)=>a+b,0)/v.length:undefined;
  const max=(v:number[])=>v.length?v.reduce((a,b)=>Math.max(a,b),0):undefined;
  add('afstand',samples.length?Math.max(0,samples.at(-1)!.distanceM)/1000:undefined,'km');
  add('gem. snelheid',mean(series('speedKmh')),'km/u'); add('max snelheid',max(series('speedKmh')),'km/u');
  add('gem. vermogen',mean(series('power')),'W'); add('max vermogen',max(series('power')),'W');
  add('gem. cadans',mean(series('cadence')),'rpm'); add('gem. hartslag',mean(series('heartRate')),'bpm');
  const names:Record<string,string>={distance:'afstand',power:'gem. vermogen',cadence:'gem. cadans',heartrate:'gem. hartslag'};
  return {...result,metrics:metrics.map(m=>names[keys(m)]?{...m,name:names[keys(m)]!}:m)};
}
/** Never expose an official score or FTP estimate on an unfinished ride. */
export function withoutFinalAwards(result:GameResult):GameResult {
  const official=['ftp','score','geld','titel','uitkomst'];
  return {...result,partial:true,metrics:result.metrics.filter(m=>!official.includes(keys(m))&&!/^r\d+ (geld|tegen)$/.test(keys(m)))};
}
export function resultStatus(data: ResultCardData): string {
  if(data.reason==='disconnect')return 'VERBINDING VERLOREN';
  if(data.reason==='error')return 'SESSIE ONDERBROKEN';
  if(!data.completed)return data.reason==='finished'&&data.result.gameId==='ftp-test'?'GEEN GELDIG FTP-RESULTAAT':'GESTOPT';
  if(data.result.gameId==='sprint8'){
    const money=data.result.metrics.find(m=>keys(m)==='geld')?.value;
    const rival=data.result.metrics.find(m=>keys(m)==='tegenstander')?.value;
    if(money!==undefined&&rival!==undefined)return money===rival?'GELIJKSPEL':money>rival?'GEWONNEN!':'VERLOREN';
  }
  const outcome=data.result.metrics.find(m=>m.name==='uitkomst')?.unit;
  return outcome==='BUSTED'?'BUSTED!':outcome==='ESCAPED'&&data.result.gameId==='vluchten'?'ESCAPED!':'VOLTOOID!';
}
export function metricText(m:GameMetric):string {
  if(['uitkomst','titel','moeilijkheid'].includes(m.name))return m.unit;
  if(m.unit==='s')return time(m.value);
  if(m.unit==='$')return '$'+num(m.value);
  return `${num(m.value,['km','W/kg'].includes(m.unit)?2:m.unit==='km/u'||m.unit==='%'?1:0)}${m.unit?' '+m.unit:''}`;
}
export function resultRows(result:GameResult):GameMetric[] {
  return [{name:'Rijtijd',value:result.durationS,unit:'s'},...result.metrics.filter(m=>!/^R\d+ /.test(m.name)&&!['duur','rijtijd','titel','uitkomst','spelvariant','moeilijkheid'].includes(keys(m))&&Number.isFinite(m.value))];
}
function el<K extends keyof HTMLElementTagNameMap>(tag:K,cls?:string,txt?:string){const e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e;}
export function createResultCard(data: ResultCardData):HTMLElement {
  const card=el('article','gtb-result-card');
  card.append(el('div','gtb-result-brand','GRAND THEFT BIKE VI'),el('h2','gtb-result-title',data.title.toUpperCase()),el('div','gtb-result-status',resultStatus(data)));
  const grid=el('div','gtb-result-grid');for(const m of resultRows(data.result)){const tile=el('div','gtb-result-tile');tile.append(el('span',undefined,m.name),el('strong',undefined,metricText(m)));grid.append(tile);}card.append(grid);
  if(data.result.coachFeedback)card.append(el('p','gtb-result-coach',data.result.coachFeedback));
  card.append(el('small',undefined,new Date(data.result.startedAt).toLocaleDateString('nl-NL')));return card;
}
/** Build a self-contained PNG. Canvas-only: no cross-origin images or private profile data. */
export function resultPng(data:ResultCardData):Promise<File|null>{
  try {
    const rows=resultRows(data.result), canvas=document.createElement('canvas');canvas.width=1080;
    canvas.height=350+Math.ceil(rows.length/2)*126+(data.result.coachFeedback?130:0);
    const g=canvas.getContext('2d');if(!g||!canvas.toBlob)return Promise.resolve(null);
    const gradient=g.createLinearGradient(0,0,1080,canvas.height);gradient.addColorStop(0,'#10051e');gradient.addColorStop(1,'#302048');g.fillStyle=gradient;g.fillRect(0,0,1080,canvas.height);
    g.strokeStyle='#35e5ed';g.lineWidth=4;g.strokeRect(26,26,1028,canvas.height-52);
    const fit=(str:string,x:number,y:number,width:number,size:number,color:string)=>{g.fillStyle=color;let n=size;do{g.font=`bold ${n}px sans-serif`;n-=1;}while(g.measureText(str).width>width&&n>13);g.fillText(str,x,y,width);};
    fit('GRAND THEFT BIKE VI',56,87,968,31,'#ff83c9');fit(data.title.toUpperCase(),56,159,968,60,'#35e5ed');fit(resultStatus(data),56,222,968,39,'#ffe066');
    rows.forEach((m,i)=>{const x=56+(i%2)*490,y=260+Math.floor(i/2)*126;g.fillStyle='#160f2b';g.fillRect(x,y,478,112);g.strokeStyle='#4a748b';g.lineWidth=2;g.strokeRect(x,y,478,112);fit(m.name.toUpperCase(),x+17,y+34,444,24,'#ffb0dd');fit(metricText(m),x+17,y+86,444,44,'#ffffff');});
    if(data.result.coachFeedback)fit(data.result.coachFeedback,56,canvas.height-116,968,25,'#ffb0dd');
    fit(new Date(data.result.startedAt).toLocaleDateString('nl-NL')+'  ·  GTBVI',56,canvas.height-47,968,24,'#aab8ca');
    return new Promise(resolve=>canvas.toBlob(blob=>resolve(blob?new File([blob],'GTBVI-resultaat.png',{type:'image/png'}):null),'image/png'));
  }catch{return Promise.resolve(null);}
}
export async function shareResultFile(file:File,title:string):Promise<void>{
  try{if(navigator.canShare?.({files:[file]})&&navigator.share){await navigator.share({files:[file],title});return;}}catch(e){if((e as {name?:string}).name==='AbortError')return;}
  const url=URL.createObjectURL(file),a=el('a');a.href=url;a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
/** Samples for the independent vault view, with measured sensor values only. */
export function vaultSample(t:number,frame:{power:number|null;cadence:number|null;speed:number|null;heartRate?:number|null},distanceM:number):RideSample {
  return {t:Math.round(t*1000),power:frame.power,cadence:frame.cadence,speedKmh:frame.speed,heartRate:frame.heartRate??null,gradePct:0,distanceM};
}
