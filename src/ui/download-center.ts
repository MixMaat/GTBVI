import type { App } from '../app';
import type { Screen } from '../core/router';
import { askWorker, formatBytes, presetIds, dependencyIds, remainingBytes, updateBytes, progressPercent, starsFor, type DownloadManifest, type Preset, type Progress } from '../services/downloads/manager';
import { dialogueEmoji } from './dialogue-profiles';
import './download-center.css';
const KEY='gtbvi-download-selection-v1';
const rider = new URL('../assets/sprites/cyclist-player.webp',import.meta.url).href;
const police = new URL('../assets/sprites/police-car.webp',import.meta.url).href;
const centralMessage = (text:string) => `${dialogueEmoji('Politie')} ${text}`;
function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls='', text=''): HTMLElementTagNameMap[K] { const n=document.createElement(tag); n.className=cls; n.textContent=text; return n; }
function button(text:string, fn:()=>void): HTMLButtonElement {const b=el('button','gtb-mode-button',text);b.type='button';b.onclick=fn;return b;}
async function managedModal(app:App, opts:{title:string;text:string;yesLabel:string;noLabel:string}):Promise<boolean>{
  const screen=document.querySelector<HTMLElement>('[data-screen]:not([hidden])');
  const wasInert=screen?.inert??false;
  if(screen)screen.inert=true;
  const result=app.overlays.modal(opts);
  const dialog=document.querySelector<HTMLElement>('.modal[role=dialog]');
  const buttons=dialog?Array.from(dialog.querySelectorAll<HTMLButtonElement>('button')):[];
  dialog?.setAttribute('aria-modal','true');buttons[0]?.focus();
  const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.preventDefault();buttons[0]?.click();}else if(e.key==='Tab'&&buttons.length>0){e.preventDefault();const i=buttons.findIndex(b=>b===document.activeElement);buttons[(i+(e.shiftKey?-1:1)+buttons.length)%buttons.length]?.focus();}};
  dialog?.addEventListener('keydown',key);
  try{return await result;}finally{dialog?.removeEventListener('keydown',key);if(screen)screen.inert=wasInert;}
}
function readChoice(): string[] | null { try {const v:unknown=JSON.parse(localStorage.getItem(KEY)??'null');return Array.isArray(v)&&v.every(x=>typeof x==='string')?v as string[]:null;}catch{return null;} }
function remember(ids:string[]):void {try{localStorage.setItem(KEY,JSON.stringify(ids));}catch{/* storage unavailable */}}
function makeProgress(host:HTMLElement): (p:Progress,complete?:boolean)=>void {
  const box=el('div','gtbd-progress');const stars=el('div','gtbd-stars');const track=el('div','gtbd-track');const fill=el('div','gtbd-fill');
  const car=el('img','gtbd-car');car.src=police;car.alt='';car.onerror=()=>{car.hidden=true;};const bike=el('img','gtbd-bike');bike.src=rider;bike.alt='';bike.onerror=()=>{bike.hidden=true;};track.append(fill,car,bike);
  const label=el('p','gtbd-progress-label');label.setAttribute('role','status');box.append(stars,track,label);host.append(box);
  track.setAttribute('role','progressbar');track.setAttribute('aria-label','Downloadvoortgang');track.setAttribute('aria-valuemin','0');track.setAttribute('aria-valuemax','100');
  return (p,complete=false)=>{const pct=progressPercent(p,complete);const count=starsFor(pct);stars.textContent='★'.repeat(count)+'☆'.repeat(6-count);stars.setAttribute('aria-label',`${count} van 6 sterren`);track.style.setProperty('--pct',String(pct/100));track.setAttribute('aria-valuenow',String(pct));label.textContent=`${pct}% · ${formatBytes(p.doneBytes)} / ${formatBytes(p.totalBytes)} · ${p.doneFiles}/${p.totalFiles} bestanden${complete?' · DOWNLOAD VOLTOOID':p.file?' · '+p.file:''}`;};
}
export function attachDownloadCenter(app:App, registration?:Promise<ServiceWorkerRegistration>):void {
  let reg:ServiceWorkerRegistration|undefined;let active:DownloadManifest|undefined;let next:DownloadManifest|undefined;let checking=false;let shownBuild='';let firstPrompt=false;let lastCheck=0;let fullscreenAsked=false;
  const worker=()=>navigator.serviceWorker?.controller??reg?.active??undefined;
  const home=()=>app.router.currentId==='home'&&!app.session.isActive&&!app.overlays.modalOpen;
  async function check():Promise<void>{
    if(checking||!home())return;checking=true;
    try{
      if(!fullscreenAsked){fullscreenAsked=true;const key='gtb-fullscreen-choice-v1';let decided=false;try{decided=localStorage.getItem(key)==='done'||sessionStorage.getItem(key)==='done';}catch{/* optional */}const installed=Boolean((navigator as Navigator & {standalone?:boolean}).standalone)||(window.matchMedia?.('(display-mode: fullscreen), (display-mode: standalone), (display-mode: minimal-ui), (display-mode: window-controls-overlay)').matches??false);if(!decided&&!installed&&!document.fullscreenElement&&document.fullscreenEnabled!==false&&typeof document.documentElement.requestFullscreen==='function'){const yes=await managedModal(app,{title:'VOLLEDIG SCHERM',text:'Wil je overschakelen naar volledig scherm?',yesLabel:'JA, FULLSCREEN',noLabel:'NEE, DOORGAAN'});try{localStorage.setItem(key,'done');}catch{/* optional */}if(yes)try{await document.documentElement.requestFullscreen();}catch{app.overlays.toast('Volledig scherm niet beschikbaar.');}}}
      if(!home())return;const w=worker();if(!w)return;
      if(!active){if(Date.now()-lastCheck<10000)return;lastCheck=Date.now();active=await askWorker(w,{type:'GTBVI_STATUS'});lastCheck=0;}
      if(!home())return;
      if(!readChoice()&&!firstPrompt){firstPrompt=true;open(false,true);return;}
      if(Date.now()-lastCheck>60000){lastCheck=Date.now();try{const res=await fetch(new URL('download-manifest.json',reg?.scope??document.baseURI),{cache:'no-store',signal:AbortSignal.timeout(8000)});if(res.ok){const m=await res.json() as DownloadManifest;if(m.schema===1&&m.build!==active.build)next=m;else next=undefined;}void reg?.update().catch(()=>{});}catch{/* offline */}}
      if(!home())return;
      if(next&&next.build!==shownBuild){shownBuild=next.build;const yes=await managedModal(app,{title:'UNIT 6-7 · NIEUWE VERSIE',text:centralMessage('Centrale aan alle eenheden: er is een nieuwe versie van GTBVI beschikbaar. Bekijk de update wanneer je klaar bent.'),yesLabel:'NU BEKIJKEN',noLabel:'LATER'});if(yes&&home())open(true,false);}
    }catch{/* legacy worker or unsupported browser: leave the game usable */if(home()&&reg?.waiting&&!shownBuild){shownBuild='migration';await managedModal(app,{title:'UNIT 6-7 · OFFLINEBEHEER',text:centralMessage('Het nieuwe downloadbeheer staat klaar. Sluit alle GTBVI-tabbladen en open het spel opnieuw om over te stappen.'),yesLabel:'BEGREPEN',noLabel:'LATER'});}}finally{checking=false;}
  }
  function open(update=false,first=false):void {
    if(!home())return;
    let alive=true;let busy=false;
    const screen:Screen<void>={id:'gtb-downloads',canLeave:()=>!busy,onLeave:()=>{alive=false;},mount(){
      const page=el('section','screen gtbd-page');
      const content=el('div','gtbd-content');page.append(content);
      const back=button('TERUG',()=>{if(!busy)void app.router.pop();});page.append(back);
      const draw=async():Promise<void>=>{
        content.replaceChildren(el('h2','gtbd-title',update?'UPDATEBEHEER':'DOWNLOADCENTRALE'),el('p','gtbd-speaker',update?'UNIT 6-7 · POLITIECENTRALE':'SPELLEIDER · DOWNLOADBRIEFING'));
        content.append(el('p','gtbd-intro',update?centralMessage('Nieuwe bestanden in aantocht. Bekijk welke onderdelen veranderen.'):`${dialogueEmoji('Verteller')} Jij bepaalt wat meegaat op pad. Download compact, standaard, compleet of kies zelf. Ontbrekende bestanden worden online opgehaald.`));
        try{
          const w=worker();if(!w)throw new Error('Offlinebeheer is nog niet beschikbaar. Open GTBVI opnieuw nadat de installatie klaar is.');
          const m=await askWorker(w,{type:'GTBVI_STATUS'});active=m;if(!alive)return;
          content.append(el('p','gtbd-version',`ACTIEF: ${m.appVersion} · ${m.build.slice(0,8)}`));
          if(update&&next){
            const n=next;content.append(el('p','gtbd-version',`NIEUW: ${n.appVersion} · ${n.build.slice(0,8)}`));
            const changed=n.modules.filter(mod=>m.modules.find(old=>old.id===mod.id)?.version!==mod.version);content.append(el('p','', 'Gewijzigde onderdelen (nog te downloaden bestanden; cache kan extra ruimte vereisen):'));
            const checked=new Set<string>(n.modules.filter(mod=>mod.required||m.modules.find(old=>old.id===mod.id)?.installed).map(mod=>mod.id));
            const estimate=el('p','gtbd-version');const calc=()=>{estimate.textContent=`Nog te downloaden in selectie: ${formatBytes(n.modules.filter(mod=>dependencyIds(n,[...checked]).has(mod.id)).reduce((sum,mod)=>sum+updateBytes(m,mod),0))}`;};
            for(const mod of changed){const row=el('label','gtbd-module');const input=el('input');input.type='checkbox';input.checked=checked.has(mod.id);input.disabled=mod.required;input.onchange=()=>{if(input.checked)checked.add(mod.id);else checked.delete(mod.id);calc();};row.append(input,el('span','',`${mod.name} · ${mod.required?'basis (verplicht bij overstap)':'optioneel'} · ${formatBytes(updateBytes(m,mod))}`));content.append(row);}
            calc();content.append(estimate,el('p','','De actieve versie blijft behouden tot alle oude GTBVI-tabbladen gesloten zijn. Er wordt nooit tijdens een rit herladen. Er zijn geen aparte release notes opgegeven.'));
            const message=el('p','gtbd-message');const pHost=el('div');const stage=button('UPDATE VOORBEREIDEN',()=>{void(async()=>{if(busy)return;busy=true;stage.disabled=true;back.disabled=true;message.textContent='';pHost.replaceChildren();try{await reg?.update();const waiting=reg?.waiting;if(!waiting)throw new Error('De nieuwe basis wordt nog geïnstalleerd of is niet beschikbaar. Probeer opnieuw.');const staged=await askWorker(waiting,{type:'GTBVI_STATUS'});if(staged.build!==n.build)throw new Error('Er staat inmiddels een andere build klaar. Open updatebeheer opnieuw.');const progress=makeProgress(pHost);let last:Progress={doneBytes:0,totalBytes:0,doneFiles:0,totalFiles:0};progress(last);await askWorker(waiting,{type:'GTBVI_DOWNLOAD',build:n.build,ids:[...checked]},p=>{last=p;progress(p);});progress({...last,doneBytes:last.totalBytes,doneFiles:last.totalFiles},true);remember([...dependencyIds(n,[...checked])]);message.textContent=centralMessage('Update voorbereid. Sluit alle GTBVI-tabbladen en open het spel opnieuw.');}catch(e){message.textContent=String(e);}finally{busy=false;stage.disabled=false;back.disabled=false;}})();});stage.classList.add('p');content.append(stage,pHost,message);return;
          }
          const list=el('div','gtbd-list');const estimate=el('p','gtbd-version');const controls=el('div','gtbd-presets');const msg=el('p','gtbd-message');const pHost=el('div');
          let selected=new Set((readChoice()??presetIds(m,'compact')).filter(id=>m.modules.some(mod=>mod.id===id)));const inputs=new Map<string,HTMLInputElement>();
          const presets: [Preset,string][]=[['compact','COMPACT'],['standard','STANDAARD'],['complete','COMPLEET'],['custom','ZELF KIEZEN']];
          const selectedIds=dependencyIds(m,[...selected]);
          let currentPreset:Preset=presets.find(([preset])=>{if(preset==='custom')return false;const ids=dependencyIds(m,presetIds(m,preset));return ids.size===selectedIds.size&&[...ids].every(id=>selectedIds.has(id));})?.[0]??'custom';
          const presetButtons=new Map<Preset,HTMLButtonElement>();
          const recalc=()=>{estimate.textContent=`Nog te downloaden: ${formatBytes(remainingBytes(m,[...selected]))} · lokaal: ${formatBytes(m.modules.reduce((n,x)=>n+(x.localBytes??0),0))}`;for(const [preset,b] of presetButtons)b.setAttribute('aria-pressed',String(preset===currentPreset));};
          for(const [preset,title] of presets){const b=button(title,()=>{if(busy)return;currentPreset=preset;if(preset!=='custom'){selected=new Set(presetIds(m,preset));for(const [id,input] of inputs)input.checked=selected.has(id);}recalc();});presetButtons.set(preset,b);controls.append(b);}
          for(const mod of m.modules){const row=el('label','gtbd-module');const input=el('input');input.type='checkbox';input.checked=mod.required||selected.has(mod.id);input.disabled=mod.required;inputs.set(mod.id,input);input.onchange=()=>{currentPreset='custom';if(input.checked)selected.add(mod.id);else selected.delete(mod.id);recalc();};const body=el('span');body.append(el('strong','',mod.name),el('small','',`${mod.installed?'LOKAAL':mod.localBytes?'GEDEELTELIJK':'ONLINE'} · ${formatBytes(mod.bytes)} · ${mod.description}`));row.append(input,body);list.append(row);}
          recalc();content.append(controls,estimate,list);void navigator.storage?.estimate?.().then(v=>{if(alive&&v.quota!==undefined&&v.usage!==undefined)content.append(el('p','gtbd-version',`Geschatte beschikbare browseropslag: ${formatBytes(Math.max(0,v.quota-v.usage))}`));}).catch(()=>{});
          const download=button('KEUZE BEVESTIGEN / DOWNLOADEN',()=>{void(async()=>{if(busy)return;busy=true;download.disabled=true;back.disabled=true;for(const input of inputs.values())input.disabled=true;msg.textContent='';pHost.replaceChildren();try{const ids=[...dependencyIds(m,[...selected])];const storage=await navigator.storage?.estimate?.();if(storage?.quota!==undefined&&storage.usage!==undefined&&storage.quota-storage.usage<remainingBytes(m,ids))throw new Error('Onvoldoende geschatte opslagruimte. Kies minder onderdelen.');if(ids.some(id=>id!=='core'))void navigator.storage?.persist?.().catch(()=>{});const progress=makeProgress(pHost);progress({doneBytes:0,totalBytes:remainingBytes(m,ids),doneFiles:0,totalFiles:0});let last:Progress={doneBytes:0,totalBytes:0,doneFiles:0,totalFiles:0};const installed=await askWorker(w,{type:'GTBVI_DOWNLOAD',build:m.build,ids},p=>{last=p;progress(p);});active=installed;remember(ids);progress({...last,doneBytes:last.totalBytes,doneFiles:last.totalFiles},true);msg.textContent=centralMessage('CENTRALE: download voltooid. Je kunt verder fietsen.');for(const mod of installed.modules){const input=inputs.get(mod.id);if(input){const small=input.parentElement?.querySelector('small');if(small)small.textContent=`${mod.installed?'LOKAAL':mod.localBytes?'GEDEELTELIJK':'ONLINE'} · ${formatBytes(mod.bytes)} · ${mod.description}`;}}m.modules=installed.modules;recalc();}catch(e){msg.textContent=`Download mislukt: ${String(e)}. Probeer opnieuw; reeds opgeslagen bestanden blijven behouden.`;}finally{busy=false;download.disabled=false;back.disabled=false;for(const mod of m.modules){const input=inputs.get(mod.id);if(input)input.disabled=mod.required;}}})();});download.classList.add('p');content.append(download,pHost,msg);
          const remove=button('NIET-GEKOZEN LOKALE MODULES VERWIJDEREN',()=>{void(async()=>{if(busy)return;const keep=dependencyIds(m,[...selected]);const ids=m.modules.filter(mod=>!mod.required&&!keep.has(mod.id)&&(mod.localBytes??0)>0).map(mod=>mod.id);if(!ids.length){msg.textContent='Geen niet-gekozen lokale modules.';return;}busy=true;back.disabled=true;remove.disabled=true;download.disabled=true;try{const yes=await managedModal(app,{title:'OPSLAG VRIJMAKEN',text:'Niet-geselecteerde onderdelen worden verwijderd. Je kunt ze later opnieuw downloaden.',yesLabel:'VERWIJDEREN',noLabel:'ANNULEREN'});if(yes){active=await askWorker(w,{type:'GTBVI_REMOVE',build:m.build,ids});remember([...selected]);busy=false;await draw();return;}}catch(e){msg.textContent=String(e);}finally{busy=false;back.disabled=false;remove.disabled=false;download.disabled=false;}})();});content.append(remove);
          if(first)content.append(button('LATER · COMPACT',()=>{if(busy)return;remember(presetIds(m,'compact'));void app.router.pop();}));
        }catch(e){if(alive)content.append(el('p','gtbd-message',String(e)),button('OPNIEUW PROBEREN',()=>void draw()));}
      };void draw();return page;
    }};app.router.push(screen,undefined);
  }
  registration?.then(r=>{reg=r;void check();}).catch(()=>{});
  // Only offer configuration/update at home; the existing overlay queue handles the dialog.
  const tick=()=>{if(!home())return;const page=document.querySelector<HTMLElement>('[data-screen="home"]');if(reg&&page&&!page.querySelector('[data-gtbd]')){const b=button('DOWNLOADS',()=>open(false,false));b.dataset.gtbd='true';const u=button('UPDATES',()=>{if(next)open(true,false);else app.overlays.toast('Geen nieuwe versie gevonden.');});const full=page.querySelector('.gtb-home-fullscreen');if(full)full.after(b,u);else page.append(b,u);}void check();};
  setInterval(tick,2000);tick();
}
