import { customPhotoControls } from './training-custom-photo';
import { setTrainingLocation } from './training-scene';
import './training-menu.css';
import { rivalTrainingScreen } from './rival-training';
import type { RivalCoach } from '../services/training/rivals';
import { studioInbox } from './studio-inbox';
import { studioLinks } from './studio-links';
import type { Router, Screen } from '../core/router';
import { validateTraining, type Training } from '../services/training/model';
import { trainingCatalog, trainingSummary } from '../services/training/catalog';
import { trainingEnvironmentPicker } from './environment-picker';
const key='gtb-training-library-v1';
type Entry={id:string;training:Training};
const modeNames={erg:'ERG',sim:'SIM',mixed:'ERG + SIM'};
const intensityNames={low:'Laag',medium:'Gemiddeld',high:'Hoog',unknown:'Niet vooraf bepaald'};
function el<K extends keyof HTMLElementTagNameMap>(tag:K,text='',cls=''):HTMLElementTagNameMap[K]{const e=document.createElement(tag);e.textContent=text;e.className=cls;return e;}
function duration(seconds:number){return `${Math.floor(seconds/60)} min${seconds%60 ? ` ${seconds%60} s` : ''}`;}
function profile(t:Training):HTMLElement {
 const p=el('div','','training-profile');p.setAttribute('aria-hidden','true');
 for(const s of t.segments){const b=el('div');b.style.flex=String(s.seconds);b.style.height=`${s.mode==='sim'?55:Math.max(8,Math.min(100,s.target/1.5))}%`;b.style.background=s.mode==='sim'?'#8754ba':s.target>105?'#b93c57':s.target>85?'#b87932':'#287c91';b.title=`${duration(s.seconds)} · ${s.mode==='erg'?`${s.target}% FTP`:`${s.target}% helling`}`;p.append(b);}
 return p;
}
function metadata(t:Training):string{const s=trainingSummary(t);return `${duration(s.seconds)} · ${modeNames[s.mode]} · ${t.segments.length} segmenten`;}
export function trainingCreator(router:Router,start:(t:Training,coach?:RivalCoach)=>void,rules?:()=>void,signal?:AbortSignal):Screen<void>{
 let entries:Entry[]=[];let refresh=()=>{};let detach=()=>{};
 const persist=(next:Entry[])=>{localStorage.setItem(key,JSON.stringify(next));entries=next;};
 const reload=()=>{const raw:unknown=JSON.parse(localStorage.getItem(key)??'[]');if(!Array.isArray(raw))throw Error('Ongeldige trainingsbibliotheek');entries=raw as Entry[];};
 const back=()=>void router.pop();
 function detail(id:string):Screen<void>{return {id:`training:${id}`,mount(){
   const page=el('section','','screen game-choice training-editor training-detail');
   const t=validateTraining(entries.find(e=>e.id===id)!.training);const s=trainingSummary(t);
   page.append(el('h2',t.name),el('p',metadata(t)),profile(t),el('p',`Geplande intensiteit: ${intensityNames[s.intensity]}${s.average===null?'':` (${Math.round(s.average)}% FTP gemiddeld)`}.`));
   const segments=el('details','','training-segment-list');segments.append(el('summary','Bekijk alle segmenten'));
   const list=el('ol');for(const seg of t.segments)list.append(el('li',`${duration(seg.seconds)} · ${seg.mode==='erg'?`ERG ${seg.target}% FTP`:`SIM ${seg.target}% helling`}`));segments.append(list);if(t.preferredEnvironment)setTrainingLocation(t.preferredEnvironment);page.append(segments,trainingEnvironmentPicker());
   const go=el('button','START TRAINING','p');go.onclick=()=>start(t);page.append(go);
   const actions=el('div','','training-actions');const exp=el('button','EXPORT JSON');exp.onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(t,null,2)],{type:'application/json'}));const a=el('a');a.href=url;a.download='training.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
   const b=el('button','← TERUG');b.onclick=back;actions.append(exp,b);page.append(actions);
   const error=el('p');error.setAttribute('role','alert');const remove=el('button','Training verwijderen','training-remove');remove.onclick=()=>{if(!confirm('Training verwijderen?'))return;try{reload();persist(entries.filter(e=>e.id!==id));back();}catch(e){error.textContent=String(e);}};page.append(remove,error);return page;
 }};}
 return {id:'training-creator',onResume(){refresh();},onLeave(){detach();},mount(){
 const page=el('section','','screen game-choice training-editor');page.append(el('h2','TRAININGEN'));
 const rival=el('button','','training-rivals-feature');rival.type='button';rival.append(el('strong','TRAIN WITH THE RIVALS'),el('span','Train samen met een van de zeven Sprint 8-rivalen. Kies je coach, trainingsduur en moeilijkheid.'),el('span','KIES JE RIVAL →','training-rivals-cta'));
 rival.onclick=()=>router.push({id:'training-rivals',mount(){const p=el('section','','screen game-choice training-editor');rivalTrainingScreen(p,back,start);return p;}},undefined);page.append(rival);const settings=el('details');const summary=el('summary','Trainingsomgeving / eigen foto');settings.append(summary,customPhotoControls(()=>{}));settings.addEventListener('toggle',()=>{if(settings.open)settings.replaceChildren(summary,customPhotoControls(()=>{}));});page.append(settings,el('h3','EIGEN TRAININGEN','training-own-heading'));
 const filters=el('div','','training-filters');const search=el('input');search.type='search';search.placeholder='Zoek op naam';search.setAttribute('aria-label','Zoek training op naam');filters.append(search);
 const select=(label:string,options:readonly (readonly [string,string])[])=>{const sel=el('select');sel.setAttribute('aria-label',label);for(const [v,t] of options)sel.add(new Option(t,v));filters.append(sel);return sel;};
 const mode=select('Trainingsvorm',[['all','Alle trainingsvormen'],['erg','ERG'],['sim','SIM'],['mixed','ERG + SIM']]);
 const time=select('Trainingsduur',[['all','Alle trainingsduren'],['short','< 30 min'],['medium','30 tot < 60 min'],['long','60–90 min'],['extra','> 90 min']]);
 const intensity=select('Geplande intensiteit',[['all','Alle intensiteiten'],['low','Laag (< 65% FTP)'],['medium','Gemiddeld (65 tot <85% FTP)'],['high','Hoog (≥ 85% FTP)'],['unknown','Niet vooraf bepaald']]);
 const sort=select('Sorteren',[['name','Sorteer: naam'],['duration','Sorteer: duur'],['intensity','Sorteer: intensiteit']]);const direction=select('Sorteerrichting',[['asc','Oplopend'],['desc','Aflopend']]);page.append(filters);
 const library=el('div','','training-library');const error=el('p');error.setAttribute('role','alert');page.append(error,library);
 const render=()=>{library.replaceChildren();const valid=entries.filter(e=>{try{if(typeof e.id!=='string')return false;validateTraining(e.training);return true;}catch{return false;}});const list=trainingCatalog(valid,{query:search.value,mode:mode.value,duration:time.value,intensity:intensity.value,sort:sort.value,direction:direction.value});
 if(!list.length)library.append(el('p',valid.length?'Geen trainingen gevonden met deze filters.':'Nog geen opgeslagen trainingen. Maak er een in GTBVI Studio of importeer JSON.'));
 for(const e of list){const card=el('button','','training-card');card.type='button';card.append(el('strong',e.training.name),profile(e.training),el('small',metadata(e.training)),el('small',`Intensiteit: ${intensityNames[trainingSummary(e.training).intensity]}`));card.onclick=()=>router.push(detail(e.id),undefined);library.append(card);}};
 const sync=()=>{try{error.textContent='';reload();for(const item of studioInbox('training')){try{const t=validateTraining(JSON.parse(item.text));const id='studio-'+item.id;persist([...entries.filter(e=>e.id!==id),{id,training:t}]);localStorage.removeItem(item.key);}catch(e){error.textContent='Studio-import mislukt: '+String(e);}}}catch(e){error.textContent=String(e);}render();};
 search.oninput=render;for(const sel of [mode,time,intensity,sort,direction])sel.onchange=render;
 const actions=el('div','','training-actions');const file=el('input');file.type='file';file.setAttribute('aria-label','Training JSON importeren');file.accept='.json,application/json';file.hidden=true;const imp=el('button','JSON IMPORTEREN');imp.onclick=()=>file.click();
 file.onchange=async()=>{const f=file.files?.[0];file.value='';if(!f)return;try{if(f.size>1000000)throw Error('Bestand te groot');const t=validateTraining(JSON.parse(await f.text()) as Training);reload();persist([...entries,{id:crypto.randomUUID(),training:t}]);search.value='';mode.value=time.value=intensity.value='all';sync();}catch(e){error.textContent=String(e);}};actions.append(imp,file);page.append(actions);
 const studio=el('div','','training-studio-feature');studio.append(el('strong','GTBVI STUDIO'),el('p','Maak of wijzig trainingen in Studio. Opgeslagen trainingen worden automatisch geladen.'));studioLinks(studio,'training',false);page.append(studio);
 if(rules){const b=el('button','SPELREGELS');b.onclick=rules;page.append(b);}const b=el('button','← TERUG');b.onclick=back;page.append(b);
 const onFocus=()=>{if(!page.hidden&&!signal?.aborted)sync();};const onStorage=(e:StorageEvent)=>{if(e.key===null||e.key===key||e.key.startsWith('gtb-studio-inbox-v1:training:'))onFocus();};
 const onVisibility=()=>{if(document.visibilityState==='visible')onFocus();};const opts=signal?{signal}:undefined;window.addEventListener('focus',onFocus,opts);window.addEventListener('storage',onStorage,opts);document.addEventListener('visibilitychange',onVisibility,opts);detach=()=>{window.removeEventListener('focus',onFocus);window.removeEventListener('storage',onStorage);document.removeEventListener('visibilitychange',onVisibility);};refresh=sync;sync();return page;
 }};
}
