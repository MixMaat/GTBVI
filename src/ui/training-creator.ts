import type { Screen } from '../core/router';
import { validateTraining, type Training, type Segment } from '../services/training/model';
import { sceneryChoices, sceneryPreference, setSceneryPreference } from './scenery-627';
const key='gtb-training-library-v1';
type Entry={id:string;training:Training};
export function trainingCreator(back:()=>void,start:(t:Training)=>void,rules?:()=>void):Screen<void>{
 let entries:Entry[]=[];try{entries=JSON.parse(localStorage.getItem(key)??'[]') as Entry[];}catch{/* empty */}
 let id='', title='Mijn training', segments:Segment[]=[{mode:'erg',seconds:300,target:60},{mode:'sim',seconds:300,target:2}];
 return {id:'training-creator',mount(){
 const page=document.createElement('section');page.className='screen game-choice training-editor';const add=<K extends keyof HTMLElementTagNameMap>(tag:K,text:string,parent:HTMLElement=page)=>{const e=document.createElement(tag);e.textContent=text;parent.append(e);return e;};
 add('h2','TRAININGEN');if(rules)add('button','Spelregels').onclick=rules;
 const library=add('select','');const name=add('input','');name.value=title;name.maxLength=100;name.setAttribute('aria-label','Naam training');name.oninput=()=>{title=name.value;};
 const profile=add('div','');profile.className='training-profile';const stats=add('p','');const rows=add('div','');const error=add('p','');error.setAttribute('role','alert');
 const current=()=>validateTraining({name:title,segments});const safe=(fn:()=>void)=>{try{error.textContent='';fn();}catch(e){error.textContent=String(e);}};
 const persist=(next:Entry[])=>{localStorage.setItem(key,JSON.stringify(next));entries=next;};
 const list=()=>{library.replaceChildren(new Option('Nieuwe training',''));for(const e of entries)library.add(new Option(e.training.name,e.id));library.value=id;};
 const preview=()=>{profile.replaceChildren();let total=0;for(const s of segments){const b=add('div',`${s.mode.toUpperCase()} ${s.target}%`,profile);b.style.flex=String(Math.max(1,s.seconds||1));b.style.height=`${s.mode==='sim'?55:Math.max(8,Math.min(100,s.target/1.5))}%`;b.style.background=s.mode==='sim'?'#8754ba':s.target>105?'#b93c57':s.target>85?'#b87932':'#287c91';total+=s.seconds||0;}stats.textContent=`${Math.floor(total/60)} min ${total%60} s · ${segments.length} segmenten`;};
 const draw=()=>{rows.replaceChildren();segments.forEach((s,i)=>{const row=add('div','',rows);row.className='training-segment';const mode=add('select','',row);for(const v of ['erg','sim'])mode.add(new Option(v.toUpperCase(),v));mode.value=s.mode;mode.onchange=()=>{s.mode=mode.value==='erg'?'erg':'sim';s.target=s.mode==='erg'?60:0;draw();};const num=(label:string,k:'seconds'|'target')=>{const n=add('input','',row);n.type='number';n.setAttribute('aria-label',label);n.title=label;n.value=String(s[k]);n.oninput=()=>{s[k]=n.valueAsNumber;preview();};};num('Duur (s)','seconds');num(s.mode==='erg'?'Doel (% FTP)':'Helling (%)','target');add('button','×',row).onclick=()=>{segments.splice(i,1);draw();};});preview();};
 library.onchange=()=>{id=library.value;const e=entries.find(x=>x.id===id);title=e?.training.name??'Mijn training';segments=e?e.training.segments.map(s=>({...s})):[{mode:'erg',seconds:300,target:60}];name.value=title;draw();};list();draw();
 add('button','+').onclick=()=>{if(segments.length<100){segments.push({mode:'erg',seconds:60,target:80});draw();}};
 add('button','Opslaan').onclick=()=>safe(()=>{const t=current();const nextId=id||crypto.randomUUID();persist([...entries.filter(e=>e.id!==nextId),{id:nextId,training:t}]);id=nextId;list();});
 add('button','Dupliceren').onclick=()=>safe(()=>{const t=current();const nextId=crypto.randomUUID();t.name=(t.name+' kopie').slice(0,100);persist([...entries,{id:nextId,training:t}]);id=nextId;title=t.name;name.value=title;list();});
 add('button','Verwijderen').onclick=()=>safe(()=>{if(id&&confirm('Training verwijderen?')){persist(entries.filter(e=>e.id!==id));id='';list();}});
 add('button','Export JSON').onclick=()=>safe(()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(current(),null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='training.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
 const file=add('input','');file.type='file';file.accept='.json,application/json';file.onchange=async()=>{try{const f=file.files?.[0];if(!f)return;if(f.size>1000000)throw Error('Bestand te groot');const t=validateTraining(JSON.parse(await f.text()) as Training);id='';title=t.name;name.value=title;segments=t.segments;list();draw();}catch(e){error.textContent=String(e);}};
 const env=add('select','');env.setAttribute('aria-label','Omgeving');for(const [v,l] of sceneryChoices)env.add(new Option(l,v));env.value=sceneryPreference('training');env.onchange=()=>setSceneryPreference('training',env.value);
 add('button','START TRAINING').onclick=()=>safe(()=>start(current()));add('button','TERUG').onclick=back;return page;}};}
