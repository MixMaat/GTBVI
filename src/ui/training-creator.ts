import './training-menu.css';
import {rivalTrainingScreen} from './rival-training';
import type {RivalCoach} from '../services/training/rivals';
import { studioInbox } from './studio-inbox';
import { studioLinks } from './studio-links';
import type { Screen } from '../core/router';
import { validateTraining, type Training, type Segment } from '../services/training/model';
import { trainingLocations, trainingLocation, setTrainingLocation } from './training-scene';
const key='gtb-training-library-v1';
type Entry={id:string;training:Training};
export function trainingCreator(back:()=>void,start:(t:Training,coach?:RivalCoach)=>void,_rules?:()=>void):Screen<void>{
 let entries:Entry[]=[];try{entries=JSON.parse(localStorage.getItem(key)??'[]') as Entry[];}catch{/* empty */}
 let id='', title='', segments:Segment[]=[];
 return {id:'training-creator',mount(){
 const page=document.createElement('section');page.className='screen game-choice training-editor';const add=<K extends keyof HTMLElementTagNameMap>(tag:K,text:string,parent:HTMLElement=page)=>{const e=document.createElement(tag);e.textContent=text;parent.append(e);return e;};
 add('h2','TRAININGEN');
 const rivalPage=add('button','');rivalPage.type='button';rivalPage.className='training-rivals-feature';
 add('strong','TRAIN WITH THE RIVALS',rivalPage);add('span','Train samen met een van de zeven Sprint 8-rivalen. Kies je coach, trainingsduur en moeilijkheid en volg zijn of haar persoonlijke trainingsprogramma.',rivalPage);add('span','KIES JE RIVAL →',rivalPage).className='training-rivals-cta';
 rivalPage.onclick=()=>{const original=Array.from(page.childNodes);rivalTrainingScreen(page,()=>page.replaceChildren(...original),start);};
 add('h3','Of kies of maak een eigen training').className='training-own-heading';
 const studio=add('div','');studio.className='training-studio-feature';add('strong','GTBVI STUDIO',studio);add('p','Maak je eigen ERG- of SIM-training in Studio. Sla deze op in GTBVI en kies hieronder je training.',studio);
 studioLinks(studio,'training');
 const library=add('select','');const name=add('input','');name.readOnly=true;name.value=title;name.maxLength=100;name.setAttribute('aria-label','Naam training');name.oninput=()=>{title=name.value;};
 const profile=add('div','');profile.className='training-profile';const stats=add('p','');const error=add('p','');error.setAttribute('role','alert');
 const current=()=>validateTraining({name:title,segments});const safe=(fn:()=>void)=>{try{error.textContent='';fn();}catch(e){error.textContent=String(e);}};
 const persist=(next:Entry[])=>{localStorage.setItem(key,JSON.stringify(next));entries=next;};
 const list=()=>{library.replaceChildren(new Option('Kies een training',''));for(const e of entries)library.add(new Option(e.training.name,e.id));library.value=id;};
 const preview=()=>{profile.replaceChildren();let total=0;for(const s of segments){const b=add('div',`${s.mode.toUpperCase()} ${s.target}%`,profile);b.style.flex=String(Math.max(1,s.seconds||1));b.style.height=`${s.mode==='sim'?55:Math.max(8,Math.min(100,s.target/1.5))}%`;b.style.background=s.mode==='sim'?'#8754ba':s.target>105?'#b93c57':s.target>85?'#b87932':'#287c91';total+=s.seconds||0;}stats.textContent=`${Math.floor(total/60)} min ${total%60} s · ${segments.length} segmenten`;};
 const draw=()=>{preview();};
 const sync=()=>{try{entries=JSON.parse(localStorage.getItem(key)??'[]') as Entry[];}catch{/* retain current list */}for(const item of studioInbox('training')){try{const t=validateTraining(JSON.parse(item.text));const nextId='studio-'+item.id;persist([...entries.filter(e=>e.id!==nextId),{id:nextId,training:t}]);localStorage.removeItem(item.key);}catch(e){error.textContent='Studio-import mislukt: '+String(e);}}list();};
 library.onchange=()=>{id=library.value;const e=entries.find(x=>x.id===id);title=e?.training.name??'';segments=e?e.training.segments.map(s=>({...s})):[];name.value=title;draw();};sync();draw();
 add('button','Opslaan').onclick=()=>safe(()=>{const t=current();const nextId=id||crypto.randomUUID();persist([...entries.filter(e=>e.id!==nextId),{id:nextId,training:t}]);id=nextId;list();});
 add('button','Verwijderen').onclick=()=>safe(()=>{if(id&&confirm('Training verwijderen?')){persist(entries.filter(e=>e.id!==id));id='';title='';segments=[];name.value='';list();draw();}});
 add('button','Export JSON').onclick=()=>safe(()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(current(),null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='training.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
 const file=add('input','');file.type='file';file.accept='.json,application/json';file.onchange=async()=>{try{const f=file.files?.[0];if(!f)return;if(f.size>1000000)throw Error('Bestand te groot');const t=validateTraining(JSON.parse(await f.text()) as Training);id=crypto.randomUUID();persist([...entries,{id,training:t}]);title=t.name;name.value=title;segments=t.segments;list();draw();}catch(e){error.textContent=String(e);}};
 add('button','Ververs Studio-trainingen').onclick=sync;
 const env=add('select','');env.setAttribute('aria-label','Omgeving');for(const [v,l] of trainingLocations)env.add(new Option(l,v));env.value=trainingLocation();env.onchange=()=>setTrainingLocation(env.value);
 add('button','START TRAINING').onclick=()=>safe(()=>start(current()));add('button','TERUG').onclick=back;return page;}};}
