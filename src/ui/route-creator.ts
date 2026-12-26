import type { Screen } from '../core/router';
import type { RouteDef } from '../services/routes/types';
import { makeProfile, makeTrack, exportRoute, downloadRoute, type ProfileSegment, type TrackPoint } from '../services/routes/creator';
import type { RouteScreensOpts } from './routes-screens';
import { bewaarRoute } from '../services/routes/store';

export function creatorScreen(o:RouteScreensOpts, mode:'profile'|'map', show:(r:RouteDef)=>void):Screen<void> {
  let alive=true;
  return {id:'route-creator-'+mode,onLeave(){alive=false;},mount(){
    const root=document.createElement('section');root.className='screen routes route-creator';
    const heading=document.createElement('h2');heading.textContent=mode==='profile'?'ROUTEPROFIEL MAKEN':'ROUTE TEKENEN';root.append(heading);
    const status=document.createElement('p');status.setAttribute('role','status');
    const button=(label:string,fn:()=>void)=>{const b=document.createElement('button');b.textContent=label;b.onclick=fn;return b;};
    root.append(button('← Terug',()=>void o.router.pop()));
    let busy=false;
    async function save(r:RouteDef, ride:boolean){if(busy||!o.db)return;busy=true;try{await bewaarRoute(o.db,r);if(alive){if(ride)o.onRide(r);else show(r);}}catch(e){status.textContent=String(e);}finally{busy=false;}}
    if(mode==='map'){
      const frame=document.createElement('iframe');frame.title='GTBVI kaarteditor';frame.className='route-editor-frame';frame.src=import.meta.env.BASE_URL+'route-editor.html';
      const receive=(ev:MessageEvent)=>{if(!alive||ev.origin!==location.origin||ev.source!==frame.contentWindow||ev.data?.type!=='gtbvi-save-track')return;try{const r=makeTrack(String(ev.data.name||'Eigen route'),ev.data.points as TrackPoint[]);void save(r,ev.data.ride===true);}catch(e){status.textContent=String(e);}};
      window.addEventListener('message',receive);const old=this.onLeave;this.onLeave=()=>{window.removeEventListener('message',receive);old?.();};root.append(status,frame);return root;
    }
    const name=document.createElement('input');name.placeholder='Naam route';name.value='Mijn routeprofiel';name.setAttribute('aria-label','Naam route');root.append(name);
    const list=document.createElement('div');list.className='creator-segments';const canvas=document.createElement('canvas');canvas.width=640;canvas.height=140;canvas.className='creator-profile';const stats=document.createElement('p');
    let segments:ProfileSegment[]=[{km:1,grade:0},{km:2,grade:5},{km:1,grade:-5}];
    const current=()=>makeProfile(name.value,segments);
    function preview(){try{const r=current(),p=r.profile!;stats.textContent=`${(r.distanceM/1000).toFixed(2)} km · ${r.ascentM} m stijging · ${r.descentM} m daling · max. ${r.maxGradePct}%`;const ctx=canvas.getContext('2d');if(!ctx)return;ctx.clearRect(0,0,640,140);const min=Math.min(...p.e),span=Math.max(1,Math.max(...p.e)-min);ctx.beginPath();p.d.forEach((d,i)=>{const x=8+d/r.distanceM*624,y=132-(p.e[i]!-min)/span*124;if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y);});ctx.strokeStyle='#00e5ff';ctx.lineWidth=3;ctx.stroke();status.textContent='';}catch(e){stats.textContent='';canvas.getContext('2d')?.clearRect(0,0,640,140);status.textContent=String(e);}}
    function render(){list.replaceChildren();segments.forEach((s,i)=>{const row=document.createElement('div');row.className='creator-segment';const num=(key:'km'|'grade',label:string)=>{const l=document.createElement('label');l.textContent=label;const n=document.createElement('input');n.type='number';n.step='any';n.value=String(s[key]);n.oninput=()=>{s[key]=n.valueAsNumber;preview();};l.append(n);return l;};const move=(j:number)=>{if(j<0||j>=segments.length)return;[segments[i],segments[j]]=[segments[j]!,segments[i]!];render();};row.append(num('km','km'),num('grade','Helling %'),button('↑',()=>move(i-1)),button('↓',()=>move(i+1)),button('×2',()=>{segments.splice(i,0,{...s});render();}),button('×',()=>{if(segments.length>1){segments.splice(i,1);render();}}));list.append(row);});preview();}
    const act=(fn:(r:RouteDef)=>void)=>{try{fn(current());}catch(e){status.textContent=String(e);}};
    name.oninput=preview;root.append(canvas,stats,list,button('+ Segment',()=>{segments.push({km:1,grade:0});render();}),button('Omkeren',()=>{segments=segments.reverse().map(s=>({...s,grade:-s.grade}));render();}),button('Export JSON',()=>act(r=>downloadRoute(r.name,exportRoute(r),'json'))),button('Opslaan',()=>act(r=>void save(r,false))),button('Opslaan & rijden',()=>act(r=>void save(r,true))),status);render();return root;
  }};
}
