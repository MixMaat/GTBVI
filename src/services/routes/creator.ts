import { parseGpx, haversine } from './gpx';
import type { RouteDef } from './types';
export interface ProfileSegment { km: number; grade: number; name?: string }
export interface TrackPoint { lat: number; lng: number; ele?: number | null }
const id = () => 'eigen-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
export function makeProfile(name: string, segments: readonly ProfileSegment[]): RouteDef {
  if (!name.trim() || !segments.length || segments.length > 1000) throw new Error('Vul een naam en 1–1000 segmenten in.');
  const d = [0], e = [0]; let up = 0, down = 0;
  for (const s of segments) {
    if (!Number.isFinite(s.km) || s.km < .01 || !Number.isFinite(s.grade) || Math.abs(s.grade) > 20) throw new Error('Afstand minimaal 10 m; helling tussen -20 en 20%.');
    const len = Math.round(s.km * 1000), h = len * s.grade / 100;
    d.push(d.at(-1)! + len); e.push(e.at(-1)! + h); up += Math.max(0,h); down += Math.max(0,-h);
  }
  if (d.at(-1)! > 500000) throw new Error('Maximaal 500 km per route.');
  return { id:id(), name:name.trim(), bron:'gpx', fileName:null, distanceM:d.at(-1)!, ascentM:Math.round(up), descentM:Math.round(down), ascentBron:'routeprofiel', maxGradePct:Math.max(...segments.map(s=>s.grade)), profile:{d,e}, geo:null, hoogteNotitie:'Zelf samengesteld hoogteprofiel.', segmentNames:segments.map((s,i)=>s.name?.trim()||`Segment ${i+1}`) };
}
const esc = (s:string) => s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]!));
export function trackGpx(name:string, points:readonly TrackPoint[]): string {
  if (points.length < 2 || points.length > 30000 || points.some(p=>!Number.isFinite(p.lat)||!Number.isFinite(p.lng)||Math.abs(p.lat)>90||Math.abs(p.lng)>180)) throw new Error('Ongeldige routepunten.');
  const pts = points.length===2 ? [points[0]!, {lat:(points[0]!.lat+points[1]!.lat)/2,lng:(points[0]!.lng+points[1]!.lng)/2,ele:typeof points[0]!.ele==='number'&&typeof points[1]!.ele==='number'?(points[0]!.ele+points[1]!.ele)/2:null},points[1]!] : points;
  return `<?xml version="1.0"?><gpx version="1.1" creator="GTBVI" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>${esc(name)}</name><trkseg>${pts.map(p=>`<trkpt lat="${p.lat}" lon="${p.lng}">${typeof p.ele==='number'&&Number.isFinite(p.ele)?`<ele>${p.ele}</ele>`:''}</trkpt>`).join('')}</trkseg></trk></gpx>`;
}
export function makeTrack(name:string, points:readonly TrackPoint[]): RouteDef {
  let distance=0; for(let i=1;i<points.length;i++){const a=points[i-1]!,b=points[i]!;distance+=haversine(a.lat,a.lng,b.lat,b.lng);if(distance>500000)throw new Error('Maximaal 500 km per route.');}
  const r=parseGpx(trackGpx(name,points),name+'.gpx'); if(!r.ok) throw new Error(r.bericht);
  if(r.route.distanceM>500000) throw new Error('Maximaal 500 km per route.');
  return {...r.route, hoogteNotitie:r.route.profile?'Hoogtes zijn indicatief (kaartgegevens).':r.route.hoogteNotitie};
}
export function exportRoute(r:RouteDef):string { return JSON.stringify({format:'gtbvi-route',version:1,route:r},null,2); }
export function importRoute(text:string):RouteDef {
  const obj=JSON.parse(text); const r=obj.route;
  if(obj.format!=='gtbvi-route'||obj.version!==1||!r||typeof r.name!=='string'||!r.name.trim()||!Number.isFinite(r.distanceM)||r.distanceM<=0||r.distanceM>500000) throw new Error('Ongeldig GTBVI-routebestand.');
  const p=r.profile;
  if(p!==null && (!Array.isArray(p?.d)||!Array.isArray(p?.e)||p.d.length<2||p.d.length>30000||p.d.length!==p.e.length||p.d[0]!==0||Math.abs(p.d.at(-1)-r.distanceM)>1||p.d.some((v:number,i:number)=>!Number.isFinite(v)||(i>0&&v<=p.d[i-1]))||p.e.some((v:number)=>!Number.isFinite(v)))) throw new Error('Ongeldig hoogteprofiel.');
  if(r.geo!==null&&(!Array.isArray(r.geo)||r.geo.length<2||r.geo.length>30000||r.geo.some((v:unknown)=>!Array.isArray(v)||v.length!==2||!Number.isFinite(v[0])||!Number.isFinite(v[1])||Math.abs(v[0])>90||Math.abs(v[1])>180))) throw new Error('Ongeldige kaartgegevens.');
  for(const k of ['ascentM','descentM','maxGradePct']) if(r[k]!==null&&!Number.isFinite(r[k])) throw new Error('Ongeldige routegegevens.');
  const {preferredEnvironment,...rest}=r;
  return {...rest,...(['vice-city','ocean-drive','suburbia','eindhoven','philips-stadion','holland','alkmaar','az-stadion','italy','france','colosseum','roubaix'].includes(preferredEnvironment)?{preferredEnvironment}:{}),id:id(),bron:'gpx'} as RouteDef;
}
export function downloadRoute(name:string, content:string, ext:string):void { const url=URL.createObjectURL(new Blob([content],{type:ext==='json'?'application/json':'application/gpx+xml'})); const a=document.createElement('a'); a.href=url;a.download=(name.replace(/[^\w-]+/g,'-')||'route')+'.'+ext;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000); }
