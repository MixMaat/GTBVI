import type { Screen } from '../core/router';
import type { RouteDef } from '../services/routes/types';
import { makeProfile, exportRoute, downloadRoute, type ProfileSegment } from '../services/routes/creator';
import type { RouteScreensOpts } from './routes-screens';
import { bewaarRoute } from '../services/routes/store';

export function creatorScreen(o:RouteScreensOpts, mode:'profile', show:(r:RouteDef)=>void, existing?:RouteDef):Screen<void> {
  let alive=true;
  return {id:'route-creator-'+mode,onLeave(){alive=false;},mount(){
    const root=document.createElement('section');root.className='screen routes route-creator';
    const heading=document.createElement('h2');heading.textContent=existing?'ROUTE BEWERKEN':'ROUTEPROFIEL MAKEN';root.append(heading);
    const status=document.createElement('p');status.setAttribute('role','status');
    const button=(label:string,fn:()=>void)=>{const b=document.createElement('button');b.textContent=label;b.onclick=fn;return b;};
    root.append(button('← Terug',()=>void o.router.pop()));
    let busy=false;
    async function save(r:RouteDef, ride:boolean){if(busy||!o.db)return;busy=true;try{await bewaarRoute(o.db,r);if(alive){if(ride)o.onRide(r);else if(existing){await o.router.pop(); if(alive || existing) show(r);}else show(r);}}catch(e){status.textContent=String(e);}finally{busy=false;}}
    const name=document.createElement('input');name.placeholder='Naam route';name.value=existing?.name??'';name.setAttribute('aria-label','Naam route');root.append(name);
    const desc=document.createElement('textarea');desc.placeholder='Routebeschrijving';desc.setAttribute('aria-label','Routebeschrijving');desc.value=existing?.description??'';root.append(desc);
    const list=document.createElement('div');list.className='creator-segments';const canvas=document.createElement('canvas');canvas.width=640;canvas.height=140;canvas.className='creator-profile';const stats=document.createElement('p');
    let segments:ProfileSegment[]=existing?.profile ? existing.profile.d.slice(1).map((d,i)=>({km:(d-existing.profile!.d[i]!)/1000,grade:(existing.profile!.e[i+1]!-existing.profile!.e[i]!)/(d-existing.profile!.d[i]!)*100,name:existing.segmentNames?.[i]??`Segment ${i+1}`})) : [{km:.5,grade:3,name:'Segment 1'}];
    const current=()=>{if(segments.some(s=>s.km>20))throw new Error('Maximaal 20.000 m per segment.');const r=makeProfile(name.value||'Voorbeeld',segments);return {...r, id:existing?.id??r.id, description:desc.value.trim()};};
    function preview(){try{const r=current(),p=r.profile!;stats.textContent=`${segments.length} segmenten · ${(r.distanceM/1000).toFixed(2)} km · ${r.ascentM} m stijging · ${r.descentM} m daling · max. ${r.maxGradePct}%`;const ctx=canvas.getContext('2d');if(!ctx)return;ctx.clearRect(0,0,640,140);const min=Math.min(...p.e),span=Math.max(1,Math.max(...p.e)-min);const X=(d:number)=>8+d/r.distanceM*624,Y=(e:number)=>132-(e-min)/span*124;segments.forEach((s,i)=>{ctx.fillStyle=(s.grade<0?'#00f0ff':s.grade<3?'#5dff7a':s.grade<6?'#ffe066':s.grade<9?'#ff8a3d':'#ff4d4d')+'88';ctx.beginPath();ctx.moveTo(X(p.d[i]!),Y(p.e[i]!));ctx.lineTo(X(p.d[i+1]!),Y(p.e[i+1]!));ctx.lineTo(X(p.d[i+1]!),132);ctx.lineTo(X(p.d[i]!),132);ctx.closePath();ctx.fill();});ctx.beginPath();p.d.forEach((d,i)=>{if(i)ctx.lineTo(X(d),Y(p.e[i]!));else ctx.moveTo(X(d),Y(p.e[i]!));});ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.stroke();status.textContent='';}catch(e){stats.textContent='';canvas.getContext('2d')?.clearRect(0,0,640,140);status.textContent=String(e);}}
    function render(){list.replaceChildren();segments.forEach((s,i)=>{
      const row=document.createElement('div');row.className='creator-segment';
      const label=document.createElement('input');label.value=s.name??`Segment ${i+1}`;label.setAttribute('aria-label','Naam segment');label.oninput=()=>{s.name=label.value;};
      const num=(key:'km'|'grade',caption:string)=>{const l=document.createElement('label');l.textContent=caption;const n=document.createElement('input');n.type='text';n.inputMode=key==='km'?'numeric':'decimal';n.step=key==='km'?'1':'0.5';n.min=key==='km'?'10':'-20';n.max=key==='km'?'20000':'20';n.value=String(key==='km'?Math.round(s.km*1000):s.grade);n.oninput=()=>{s[key]=Number(n.value.replace(',','.'))/(key==='km'?1000:1);preview();};n.onchange=()=>{const v=Number(n.value.replace(',','.'));s[key]=key==='km'?Math.min(20000,Math.max(10,Number.isFinite(v)?Math.round(v):500))/1000:Math.min(20,Math.max(-20,Number.isFinite(v)?Math.round(v*2)/2:0));n.value=String(key==='km'?s.km*1000:s.grade);preview();};l.append(n);return l;};
      const move=(j:number)=>{if(j<0||j>=segments.length)return;[segments[i],segments[j]]=[segments[j]!,segments[i]!];render();};
      const grade=(d:number)=>{s.grade=Math.max(-20,Math.min(20,Math.round(((Number.isFinite(s.grade)?s.grade:0)+d)*2)/2));render();};
      row.append(label,num('km','Lengte (m)'),button('−',()=>grade(-.5)),num('grade','Helling (%)'),button('+',()=>grade(.5)),button('↑',()=>move(i-1)),button('↓',()=>move(i+1)),button('×2',()=>{if(segments.length<60){segments.splice(i,0,{...s});render();}}),button('×',()=>{if(segments.length>1){segments.splice(i,1);render();}}));list.append(row);});preview();}
    const act=(fn:(r:RouteDef)=>void)=>{try{if(!name.value.trim())throw new Error('Geef je route een naam.');fn(current());}catch(e){status.textContent=String(e);}};
    name.oninput=preview;root.append(canvas,stats,list,button('+ Segment',()=>{if(segments.length<60){segments.push({km:.5,grade:0,name:`Segment ${segments.length+1}`});render();}}),button('Omkeren',()=>{segments=segments.reverse().map(s=>({...s,grade:-s.grade}));render();}),button('Export JSON',()=>act(r=>downloadRoute(r.name,exportRoute(r),'json'))),button('Opslaan',()=>act(r=>void save(r,false))),button('Opslaan & rijden',()=>act(r=>void save(r,true))),status);render();return root;
  }};
}
