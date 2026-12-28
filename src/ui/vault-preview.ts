import { DynamicDialogue, measured } from '../core/dynamic-dialogue';
import { vaultPhaseOverlay } from './vault-phase-overlay';
import { vaultAudio } from './vault-audio';
import type { AudioEngine } from '../services/audio/engine';
import { VaultCombinationModel } from '../games/vault/combination-model';
import type { Screen } from '../core/router';
import { VaultPreviewModel, doorFrame, vaultDifficulties, vaultSeconds, vaultScales, type VaultDifficulty } from '../games/vault/preview-model';
import { VaultCadenceModel, cadenceSettings } from '../games/vault/cadence-model';
import { riderSheet } from './rider-choice';
import { VaultPowerModel, powerBands } from '../games/vault/power-model';
import type { ControlLeaseHandle, FrameInput, GameResult, RideSample } from '../types/game';
import { vaultSample, type ResultReason } from './ride-result';
import { advanceCycle } from './animation-clock';
import './vault-preview.css';
const riderUrl = new URL('../assets/sprites/cyclist-player-pedals.webp', import.meta.url).href;
const root = `${import.meta.env.BASE_URL}assets/vault/`;
const door = (n: number) => `door-frames/vault-door-${String(n).padStart(2, '0')}.webp`;
const room = (n: number) => `vault-room-0${n}.webp`;
const files = [...Array.from({length:17}, (_,i)=>door(i)), ...[1,2,3].map(room), ...['frame','opening','interior-full','interior-empty','lock-wheel','bike-trainer-base','bike-trainer-roller-01','money-bundle','gold-bar','money-bag','corridor','selection-room'].map(n=>`vault-${n}.webp`)];
export function vaultPreviewScreen(back: () => void, live?: { audio?:AudioEngine; mode?:'power'|'cadence'|'combination'; rider?:()=>unknown; ftp:()=>number; sample:()=>FrameInput; lease:()=>ControlLeaseHandle|null; now?:()=>number; onDisconnect?:(fn:()=>void)=>()=>void; onFinish?:(result:GameResult,reason:ResultReason)=>void }): Screen<void> & { dispose(): void } {
  let dispose = () => {};
  let requestExit: (()=>boolean)|null=null;
  const isCombination=live?.mode==='combination';
  const isCadence=live?.mode==='cadence';
  return { id: live?(isCombination?'vault-combination':isCadence?'vault-cadence':'vault-power'):'vault-preview', mount() {
    const game = live ? (isCombination?new VaultCombinationModel(live.ftp()):isCadence?new VaultCadenceModel(live.ftp()):new VaultPowerModel(live.ftp())) : null;
    const m = game ?? new VaultPreviewModel();
    const lease = live?.lease();
    let lastTarget=-1;
    let lastValid=performance.now();
    if(lease&&!isCadence) lease.setSimulation(0);
    if(live&&!lease) m.stop();
    const page = document.createElement('section'); page.className = 'screen vault-preview';
    const make = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '') => { const e = document.createElement(tag); e.textContent = text; return e; };
    const title = make('h2',live?(isCombination?'OPEN DE KLUIS · COMBINATIE':isCadence?'OPEN DE KLUIS · CADANS':'OPEN DE KLUIS · VERMOGEN'):'OPEN DE KLUIS · GRAFISCHE TEST');
    const info = make('p','Demo · FTP 250 W · geen trainer of ritopslag.');
    const hud = make('div'); hud.className = 'vault-preview-hud';
    const lamps = make('div'); lamps.className='vault-lamps';
    const indicators = [1,2,3].map(n=>{const e=make('span'); const icon=make('img'); icon.src=root+'vault-alarm-red.webp'; icon.alt=''; e.append(icon,make('small',`ALARM ${n}`)); e.setAttribute('role','img'); e.setAttribute('aria-label',`Alarm ${n}: uit`); lamps.append(e); return e;});
    if(isCadence)lamps.setAttribute('aria-label','Alarmen niet van toepassing');
    const stats = make('div'); stats.className='vault-stats';
    const cells = ['TIJD',isCadence?'DOEL RPM':'DOEL','ACTUEEL','CADANS','BUIT'].map(t=>{const e=make('div'); e.append(make('small',t),make('strong')); stats.append(e); return e.lastElementChild!;});
    const canvas = make('canvas'); canvas.width = 1920; canvas.height = 1080; canvas.setAttribute('aria-label','Grafische kluisdemonstratie');
    const controls = make('div'); controls.className = 'vault-preview-controls';
    const button = (text: string, fn: () => void) => { const b = make('button',text); b.type='button'; b.onclick=fn; controls.append(b); return b; };
    if(document.documentElement.requestFullscreen) button('⛶',()=>{void (document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()).catch(()=>{});});
    const range = (name: string, max: number, value: number) => { const label = make('label',name); const input = make('input'); input.type='range'; input.min='0'; input.max=String(max); input.value=String(value); label.append(input); controls.append(label); return input; };
    const power = range('Vermogen (W)',500,185);
    const opening = range('Deur',100,0), cadence = range('Cadans (rpm)',130,85), alarm = range('Alarmen',3,0), loot = range('Buit (demo)',100,0);
    const choice = make('div'); choice.className='vault-preview-choices';
    const bands=['50–70','70–80','86–94','102–108'] as const; const openTimes=[15,20,25,30];
    const choices = vaultDifficulties.map((name,i)=>{ const b=make('button'); const thumbnail=make('div'); thumbnail.className='vault-choice-thumbnail'; const picture=make('img'); picture.src=root+`vault-selection-door-0${i===0?1:i===1?2:3}.webp`; picture.alt=''; picture.style.height=`${vaultScales[i as VaultDifficulty]*100}%`;picture.style.width='100%'; thumbnail.append(picture); b.append(thumbnail,make('strong',name),make('span',isCadence?`${cadenceSettings[i as VaultDifficulty].min}–${cadenceSettings[i as VaultDifficulty].max} rpm · ${vaultSeconds[i]} s`:`${game?game.band(i as VaultDifficulty)+' W · ':''}${bands[i]}% FTP · ${vaultSeconds[i]} s`),make('span',isCadence?`ERG ${cadenceSettings[i as VaultDifficulty].erg}% FTP · ±${cadenceSettings[i as VaultDifficulty].tolerance} rpm`:`Openen: ${openTimes[i]} s`),make('span',isCadence?`Code: ${i<2?3:5} × ${5+i} s`:isCombination?`Code: ${i<2?3:5} × ${5+i} s · ±${cadenceSettings[i as VaultDifficulty].tolerance} rpm`:`Cadans: ${i<2?3:5} × ${5+i} s (later)`)); b.onclick=()=>m.select(i as VaultDifficulty); choice.append(b); return b; });
    const same=make('button'); same.onclick=()=>m.select(m.difficulty); choice.append(same);
    const fixer=new DynamicDialogue(); let lastAlarm=0, lastOpening=0, lastCode=0, lastRound=0, eventKey='', eventLines:string[]=[], eventUntil=0, dialogueTime=0;
    const chat=make('div','FIXER: Bereid je voor.'); chat.className='vault-live-dialogue';
    const stage=make('div'); stage.className='vault-stage'; const dialogue=make('div');dialogue.className='vault-warm-dialogue';dialogue.append(make('strong','FIXER · WARMING-UP'),make('p',isCombination?'Dubbele beveiliging! Houd je vermogen binnen de zone en kraak de cadanscode. Te veel kracht veroorzaakt alarmen. Drie alarmen en deze kluis sluit!':isCadence?'Deze kluis heeft een geheime code. Houd de juiste cadans lang genoeg vast om elke stap te kraken. Blijf geconcentreerd en pak die buit!':'Die kluis heeft een gevoelige beveiliging. Houd je vermogen binnen de aangegeven zone. Te weinig kracht en de deur sluit. Te veel kracht en het alarm gaat af. Drie alarmen en deze kluis is voorbij!'),make('small','De kluis blijft gesloten tot de warming-up voorbij is.'));dialogue.hidden=true;const scene=make('div');scene.className='vault-scene';scene.append(canvas,dialogue);stage.append(scene,choice);const showPhase=vaultPhaseOverlay(scene);
    let lootStart=-Infinity; const lootTest=button('Test buit',()=>{lootStart=performance.now();m.money+=100;loot.value=String(Math.min(100,Number(loot.value)+20));});
    const skip = button('Fase overslaan',()=>m.advance(m.remaining));
    const close = button('Kluis sluiten',()=>m.close());
    const stop = button('Stop',()=>{if(live)finish('user');else m.stop();});stop.className='stop';
    if(!live)button('Terug',back);
    if(live){for(const e of [power,opening,cadence,alarm,loot]) if(e.parentElement)e.parentElement.hidden=true;lootTest.hidden=skip.hidden=close.hidden=true;}
    const hidden=()=>{if(document.hidden&&live)finish('user');};document.addEventListener('visibilitychange',hidden);
    const offDisconnect=live?.onDisconnect?.(()=>finish('disconnect'));
    const sound=live?.audio?vaultAudio(live.audio):null; if(sound)controls.append(sound.el);
    page.append(title,info,hud,stats,lamps,chat,stage,controls);
    const images = new Map<string,HTMLImageElement>();
    for (const f of [...files,'rider']) { const im = new Image(); im.src=f==='rider'?(live?riderSheet(live.rider?.()):riderUrl):root+f; images.set(f,im); }
    const g = canvas.getContext('2d');
    let last = performance.now(), phase=0, handle=0, dead=false, previousRound=1, roundMoney=0;
    const startedAt=live?.now?.()??Date.now(); let elapsed=0,distance=0,lastSample=-1;
    const samples:RideSample[]=[];
    function finish(reason:ResultReason):void {
      if(dead||!game)return;
      m.stop();
      dispose();
      const result:GameResult={gameId:isCombination?'vault-combination':isCadence?'vault-cadence':'vault-power',startedAt,durationS:elapsed,samples,
        metrics:[{name:'geopende kluizen',value:game.opened,unit:''},{name:'alarmen',value:game.totalAlarms,unit:''},
          {name:'behaalde buit',value:m.money,unit:'$'},{name:'arbeid',value:game.energy,unit:'kJ'},{name:'afstand',value:distance/1000,unit:'km'}]};
      if(live?.onFinish)live.onFinish(result,reason);else back();
    }
    const draw = (now: number) => {
      if(dead) return;
      const dt=Math.max(0,Math.min(250,now-last)); last=now;
      const sample=live?.sample();
      if(game){
        if(!lease?.active){finish('disconnect');return;}
        const valid=isCadence?sample?.cadence!=null:isCombination?sample?.power!=null&&sample?.cadence!=null:sample?.power!=null;
        if(valid){lastValid=now;elapsed+=dt/1000;distance+=Math.max(0,sample?.speed??0)*dt/3600;
          if(sample&&elapsed-lastSample>=1){lastSample=elapsed;samples.push(vaultSample(elapsed,sample,distance));}
        }else if(now-lastValid>=10000){finish('disconnect');return;}
      }
      if(game){if(!lease?.active){m.stop();}else if(m.phase!=='finished'){lease.touch();const before=m.money;if(game instanceof VaultCadenceModel){const target=game.targetPower();if(target!==lastTarget){lease.setTargetPower(target);lastTarget=target;}game.tick(dt/1000,sample?.power??null,sample?.cadence??null);}else if(game instanceof VaultCombinationModel)game.tick(dt/1000,sample?.power??null,sample?.cadence??null);else game.tick(dt/1000,sample?.power??null);if(m.money>before&&now-lootStart>1200)lootStart=now;}if(m.phase==='finished'&&lease?.active)lease.release();}else m.advance(dt/1000);
      if(game&&m.phase==='finished'){finish('finished');return;}
      if(previousRound!==m.round){ opening.value='0'; alarm.value='0'; loot.value='0'; previousRound=m.round; roundMoney=m.money; }
      if(!live&&m.phase==='vault'){ m.opening=Number(opening.value); m.alarms=Number(alarm.value); }
      const missing = [...images.values()].filter(im=>im.complete&&!im.naturalWidth).length;
      info.textContent = missing ? `Grafische test: ${missing} asset(s) konden niet worden geladen.` : game ? (m.phase==='finished'?`Resultaat: $${m.money} · ${game.opened} geopend · ${game.totalAlarms} alarmen · ${Math.round(game.energy)} kJ` : (isCombination?(sample?.cadence==null||sample?.power==null):isCadence?sample?.cadence==null:sample?.power==null)?'Geen verse sensordata · tijd gepauzeerd':'') : 'Demo · FTP 250 W · geen trainer of ritopslag.';
      info.hidden=!info.textContent||m.phase==='finished';
      showPhase(m.phase,m.remaining,game?`Totale buit $${m.money} · ${game.opened} geopend · ${game.totalAlarms} alarmen · ${Math.round(game.energy)} kJ`:`Totale buit $${m.money}`);
      const labels={intro:'GTBVI',countdown:'START',warmup:'WARMING-UP',vault:'KLUIS KRAKEN',closing:'KLUIS SLUIT',exit:'KLUIS VERTREKT',recovery:'COOLING-DOWN · KIES VOLGENDE KLUIS',transition:'VOLGENDE KLUIS',finished:'AFGEROND'};
      hud.textContent=`${labels[m.phase]} · Kluis ${m.round} · ${vaultDifficulties[m.difficulty]}`;
      dialogue.hidden=m.phase!=='warmup'; sound?.update(m.phase==='warmup',m.alarms,m.round,m.phase==='finished');
      if((game instanceof VaultCadenceModel||game instanceof VaultCombinationModel)&&m.phase==='vault')hud.textContent+=` · Code ${Math.min(game.step+1,game.code.length)}/${game.code.length} · ${game.step===game.code.length?'GEKRAAKT':game.progress.toFixed(1)+' / '+cadenceSettings[m.difficulty].hold+' s'}`;
      const selecting=m.phase==='recovery'; choice.hidden=!selecting;
      choices.forEach((b,i)=>{b.hidden=i===m.difficulty; b.setAttribute('aria-pressed',String(i===m.next));});
      same.textContent=`Zelfde niveau: ${vaultDifficulties[m.difficulty]} (standaard) · gekozen: ${vaultDifficulties[m.next]}`;
      indicators.forEach((e,i)=>{const active=i<m.alarms; e.classList.toggle('active',active); e.setAttribute('aria-label',`Alarm ${i+1}: ${active?'aan':'uit'}`);});
      const watts=game?game.band():bands[m.difficulty].split('–').map(v=>Math.round(Number(v)*2.5)).join('–');
      [ `${Math.ceil(m.remaining)} s`, game instanceof VaultCadenceModel?`${['warmup','countdown','vault'].includes(m.phase)?game.target??'—':'—'} rpm`:`${watts} W`, `${live?(sample?.power??'—'):power.value} W`, `${live?(sample?.cadence??'—'):cadence.value} rpm${game instanceof VaultCombinationModel&&['warmup','countdown','vault'].includes(m.phase)?' / '+(game.target??'—')+' doel':''}`, `$${m.money}` ].forEach((v,i)=>{ const cell=cells[i]; if(cell) cell.textContent=v; });
      const tone=(value:number|null|undefined,min:number,max:number,margin:number)=>value==null?'neutral':value>=min&&value<=max?'good':value>=min-margin&&value<=max+margin?'near':'bad';
      const [lo,hi]=powerBands[m.difficulty]; const ftp=game?.ftp??250;
      const target=game instanceof VaultCadenceModel||game instanceof VaultCombinationModel?game.target:null;
      const tolerance=cadenceSettings[m.difficulty].tolerance;
      dialogueTime+=dt/1000;
      const code=game instanceof VaultCadenceModel||game instanceof VaultCombinationModel?game.step:0;
      const codePending=game instanceof VaultCadenceModel||game instanceof VaultCombinationModel?game.step<game.code.length:false;
      if(lastRound!==m.round){lastAlarm=0;lastOpening=0;lastCode=0;lastRound=m.round;eventUntil=0;}
      if(m.phase==='vault'){
        if(m.alarms>lastAlarm){eventKey='alarm-'+m.round+'-'+m.alarms;eventLines=['🚨 FIXER: Alarm '+m.alarms+'! Vermogen terug naar de doelzone.'];eventUntil=dialogueTime+3;}
        else if(m.opening>=100&&lastOpening<100){eventKey='open-'+m.round;eventLines=['🔓 FIXER: Kluis geopend! Houd de juiste zone vast.'];eventUntil=dialogueTime+4;}
        else if(code>lastCode){eventKey='code-'+m.round+'-'+code;eventLines=[codePending?'🔓 FIXER: Codestap gekraakt! Volg het volgende doel.':'🔓 FIXER: De volledige cadanscode is gekraakt!'];eventUntil=dialogueTime+3;}
      }
      lastAlarm=m.alarms;lastOpening=m.opening;lastCode=code;
      const pw=game instanceof VaultPowerModel?game.averagePower:sample?.power;
      const rpm=game instanceof VaultCadenceModel||game instanceof VaultCombinationModel?game.averageCadence:sample?.cadence;
      const say=(key:string,lines:string[],urgent=false)=>fixer.update(dialogueTime,key,lines,urgent,9);
      chat.textContent=m.phase==='warmup'?say('warm',['🎙️ FIXER: Zoek je ritme. De kluis wacht nog.'],true):m.phase==='countdown'?say('count',['🎙️ FIXER: Klaar voor de start.'],true):m.phase==='recovery'?say('rest',['🎙️ FIXER: Herstel rustig en kies je volgende kluis.','🎙️ FIXER: Kies een niveau dat bij je past.'],true):m.phase==='closing'||m.phase==='exit'?say('closing-'+m.alarms,[m.alarms>=3?'🚨 FIXER: Derde alarm! De kluis sluit.':'🎙️ FIXER: Deze kluis sluit. Tijd om te herstellen.'],true):m.phase!=='vault'?say(m.phase,['🎙️ FIXER: Bereid je voor op de volgende fase.'],true):dialogueTime<eventUntil?say(eventKey,eventLines,true):!live?say('demo',['🎙️ FIXER: Test de deur en alarmen met de schuifregelaars.']):(!isCadence&&!measured(sample?.power))||((isCadence||isCombination)&&!measured(sample?.cadence))?say('missing',['📢 FIXER: Wachten op sensorgegevens.'],true):!isCadence&&measured(pw)&&pw>ftp*hi/100?say('high',['🚨 FIXER: Te veel vermogen. Doseer, voorkom alarm.','🚨 FIXER: Vermogen omlaag naar de zone.'],true):!isCadence&&measured(pw)&&pw<ftp*lo/100?say('low',['🎙️ FIXER: Te weinig vermogen. Zoek de doelzone.','🎙️ FIXER: De deur vraagt meer kracht.']):codePending&&target!==null&&measured(rpm)&&rpm<target-tolerance?say('cadLow',['🎙️ FIXER: Cadans iets omhoog voor de code.','🎙️ FIXER: Draai sneller richting het doel.']):codePending&&target!==null&&measured(rpm)&&rpm>target+tolerance?say('cadHigh',['🎙️ FIXER: Cadans iets omlaag.','🎙️ FIXER: Zoek de aangegeven omwentelingen.']):m.opening>=100?say('openSteady',['🎙️ FIXER: De kluis is open. Houd je ritme vast.','🎙️ FIXER: De buit loopt op zolang je de zone vasthoudt.']):say('good',['🎙️ FIXER: Goed in de zone. Houd dit vast.','🎙️ FIXER: Precies de juiste aanpak.']);
      if(cells[2]) (cells[2] as HTMLElement).dataset.tone=m.phase==='vault'&&!isCadence?tone(sample?.power,ftp*lo/100,ftp*hi/100,ftp*.1):'neutral';
      if(cells[3]) (cells[3] as HTMLElement).dataset.tone=m.phase==='vault'&&target!==null?tone(sample?.cadence,target-tolerance,target+tolerance,tolerance):'neutral';
      opening.disabled=alarm.disabled=loot.disabled=close.disabled=lootTest.disabled=m.phase!=='vault'; skip.disabled=stop.disabled=m.phase==='finished';
      phase=advanceCycle(phase,live?(sample?.cadence??0):Number(cadence.value),dt);
      if(g){
        const img=(f:string,x:number,y:number,w:number,h:number)=>{const im=images.get(f);if(im?.complete&&im.naturalWidth)g.drawImage(im,x,y,w,h);};
        g.fillStyle='#101529';g.fillRect(0,0,1920,1080);
        const displayedDifficulty=m.phase==='transition'?m.next:m.difficulty;
        img(room(displayedDifficulty%3+1),0,0,1920,1080);
        if(m.phase!=='recovery') {
          g.save(); g.translate(m.phase==='exit'?1920*(1-m.remaining):m.phase==='transition'?1920*m.remaining:0,0);
          const vaultScale=.929*vaultScales[displayedDifficulty];
          // Keep the bottom and horizontal centre fixed as the vault changes size.
          g.save();g.translate(749+( .929-vaultScale)*480,138+(.929-vaultScale)*800);g.scale(vaultScale,vaultScale);
          img((game?(m.money-roundMoney)>3000:Number(loot.value)>80)?'vault-interior-empty.webp':'vault-interior-full.webp',169,134,544,544);
          img('vault-frame.webp',0,0,960,800);img('vault-opening.webp',0,0,960,800);
          const f=doorFrame(m.opening);img(door(f),0,0,960,800);
          const c=Math.cos(f*Math.PI/32);if(c>.01)img('vault-lock-wheel.webp',853-412*c-145*c,261,290*c,290);
          g.restore(); g.restore();
        }
          // Wheel centres measured approximately from the actual 384px pedal cell (82,301), (302,301).
          const scale=1.48, rx=110, ry=285, rear=rx+82*scale, front=rx+302*scale, axle=ry+301*scale;
          const k=(front-rear)/702, bx=rear-159*k, by=axle+87*scale-57*k;
          img('vault-bike-trainer-base.webp',bx,by,1040*k,137*k);
          for(const pos of [67,251,953]){g.save();g.translate(bx+pos*k,by+57*k);g.rotate(-phase*Math.PI*2);img('vault-bike-trainer-roller-01.webp',-52*k,-52*k,104*k,104*k);g.restore();}
          const rider=images.get('rider'), frame=Math.floor(phase*8);if(rider?.complete&&rider.naturalWidth)g.drawImage(rider,frame%4*384,Math.floor(frame/4)*384,384,384,rx,ry,384*scale,384*scale);
          if(m.phase==='vault'&&now-lootStart<1200){for(let i=0;i<5;i++){const t=Math.max(0,Math.min(1,(now-lootStart-i*90)/800));if(t>0&&t<1){const vs=.929*vaultScales[displayedDifficulty];const x=749+(.929-vs)*480+441*vs;const y=138+(.929-vs)*800+444*vs;img('vault-money-bundle.webp',x+(1810-x)*t,y+(50-y)*t,150*(1-.5*t),61*(1-.5*t));}}}
      }
      handle=requestAnimationFrame(draw);
    };
    handle=requestAnimationFrame(draw);
    requestExit=()=>{if(!live||dead)return true;setTimeout(()=>finish('user'),0);return false;};
    dispose=()=>{if(dead)return;dead=true;requestExit=null;sound?.dispose();cancelAnimationFrame(handle);offDisconnect?.();if(lease?.active)lease.release();document.removeEventListener('visibilitychange',hidden);};
    return page;
  }, canLeave(){return requestExit?.()??true;}, onLeave(){dispose();}, dispose(){dispose();} };
}
