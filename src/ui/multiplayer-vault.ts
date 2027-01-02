import { DynamicDialogue, measured } from '../core/dynamic-dialogue';
import { vaultPhaseOverlay } from './vault-phase-overlay';
import { vaultAudio } from './vault-audio';
import type { AudioEngine } from '../services/audio/engine';
import './vault-preview.css';
import './multiplayer-vault.css';
import { riderSheet } from './rider-choice';
import { VaultVersusModel } from '../games/vault/versus-model';
import { VaultCombinationModel } from '../games/vault/combination-model';
import { cadenceSettings } from '../games/vault/cadence-model';
import { doorFrame,vaultDifficulties,type VaultDifficulty } from '../games/vault/preview-model';
import { roleFor,type Room } from '../services/multiplayer/lobby';
import { agreedChoice,type CoopExchange,type CoopState,type CoopReply } from '../services/multiplayer/vault-coop';
import type { MatchSample } from '../services/multiplayer/sprint-match';
import { advanceCoopHost, freshCoopPair, CoopStopWindow } from '../services/multiplayer/coop-progress'; // MP-07
import { advanceVersusHost, freshVersusPair, versusResult } from '../services/multiplayer/versus-progress'; // MP-08
import { MatchRejectedError } from '../services/multiplayer/match-rejection';
import type { ControlLeaseHandle } from '../types/game';
export function mountCoop(body:HTMLElement,room:Room,id:string,exchange:CoopExchange,sample:()=>MatchSample|null,lease:ControlLeaseHandle|null,simulator?:()=>HTMLElement,back?:()=>void,audio?:AudioEngine):()=>void {
 const versus=room.settings.game==='vault-versus';
 const power=room.players.find(p=>roleFor(room,p.id)===(versus?'cracker':'power'))!, cadence=room.players.find(p=>roleFor(room,p.id)===(versus?'guard':'cadence'))!;
 const duel=new VaultVersusModel([power.ftp,cadence.ftp]);
 const isPower=id===power.id, host=id===room.host, model=new VaultCombinationModel(power.ftp); model.phase='warmup';model.remaining=30;
 if(!lease)throw Error('Trainerbesturing niet beschikbaar');
 if(isPower||versus)lease.setSimulation(0);else lease.setTargetPower(Math.round(cadence.ftp*.55));
 let lastHealthy=performance.now();
 let choice:VaultDifficulty|null=null, stop=false, dead=false, timer:ReturnType<typeof setTimeout>, reply:CoopReply|null=null, state:CoopState|null=null,last=performance.now(),lastTarget=-1,round=1;
 const stopWindow = new CoopStopWindow(); let vaultFinal = false, lastRoundTrip = Infinity;
  const fixer=new DynamicDialogue(); let alarmSeen=0,codeSeen=0,openingSeen=0,roundSeen=0,noticeUntil=0,noticeKey="",noticeText="";
 const animation=new Map<string,number>(); let animationAt=performance.now();
 const root=import.meta.env.BASE_URL+'assets/vault/';
 const text=document.createElement('p'), status=document.createElement('p'), dialog=document.createElement('p'), select=document.createElement('div'), end=document.createElement('button'), stage=document.createElement('div');
 stage.className='mp-vault-stage'; text.className='mp-vault-heading'; status.className='mp-vault-status'; dialog.className='mp-vault-dialog'; select.className='mp-vault-choices';
 stage.style.cssText='position:relative;aspect-ratio:16/9;background-size:100% 100%;background-position:center';
 const scene=document.createElement('div');scene.className='mp-vault-scene';scene.append(stage);
 const stats=document.createElement('div');stats.className='vault-stats';const cells=Array.from({length:5},()=>{const d=document.createElement('div'),label=document.createElement('small'),value=document.createElement('strong');d.append(label,value);stats.append(d);return {label,value};});
 const lamps=document.createElement('div');lamps.className='vault-lamps';const indicators=[1,2,3].map(n=>{const e=document.createElement('span'),img=document.createElement('img');img.src=root+'vault-alarm-red.webp';img.alt='';e.append(img,document.createTextNode('ALARM '+n));lamps.append(e);return e;});if(versus)lamps.setAttribute('aria-label','Alarmen niet van toepassing');
 const layer=(file:string,css:string)=>{const img=document.createElement('img');img.src=root+file;img.style.cssText='position:absolute;'+css;stage.append(img);return img;};
 const pos='left:45%;top:12%;width:48%;height:78%;object-fit:contain';
 layer('vault-interior-full.webp','left:53%;top:25%;width:27%;height:52%;object-fit:contain');layer('vault-frame.webp',pos);layer('vault-opening.webp',pos);const door=layer('door-frames/vault-door-00.webp',pos);

 for(const [i,p] of [power,cadence].entries()){const x=3+i*19;layer('vault-bike-trainer-base.webp',`left:${x}%;top:78%;width:20%;`);const rider=document.createElement('div');rider.style.cssText=`position:absolute;left:${x}%;top:40%;width:20%;aspect-ratio:1;background-image:url(${riderSheet(p.rider)});background-size:400% 200%;background-repeat:no-repeat`;stage.append(rider);rider.dataset.player=p.id;const label=document.createElement('span');label.className='mp-vault-rider-label';label.style.left=`${x}%`;label.textContent=p.name;stage.append(label);}
 for(let i=0;i<4;i++){const b=document.createElement('button');b.textContent=vaultDifficulties[i]!;b.onclick=()=>{choice=i as VaultDifficulty;};select.append(b);}
 end.textContent=versus?'STOP WEDSTRIJD':'STOP SAMEN';const requestStop = () => {
    if (dead) return;
    stop = true;
    stopWindow.request(performance.now());
    end.disabled = true;
    select.querySelectorAll('button').forEach(b => b.disabled = true);
    status.textContent = 'Samen stoppen…';
    if (lease.active) lease.release();
  };
  end.onclick=requestStop;body.classList.add('mp-vault-play');end.className='mp-vault-stop';body.replaceChildren(text,stats,lamps,status,dialog,scene,select,end);if(simulator){const details=document.createElement('details');const summary=document.createElement('summary');summary.textContent='SIMULATOR';details.append(summary,simulator());body.append(details);}if(back){const b=document.createElement('button');b.textContent='TERUG';b.onclick=back;body.append(b);}
 const showPhase=vaultPhaseOverlay(stage);
 const sound=audio?vaultAudio(audio):null;if(sound)body.append(sound.el);
 const snapshot=(paused:boolean):CoopState=>versus?({phase:duel.phase,remaining:duel.remaining,round:duel.round,difficulty:1,opening:duel.opening,alarms:0,money:Math.floor(duel.scores[0]+duel.scores[1]),target:null,step:0,steps:0,progress:0,paused,scores:[Math.floor(duel.scores[0]),Math.floor(duel.scores[1])],versusOutcome:duel.outcome}):({phase:model.phase,remaining:model.remaining,round:model.round,difficulty:model.difficulty,opening:model.opening,alarms:model.alarms,money:model.money,target:model.target,step:model.step,steps:model.code.length,progress:model.progress,paused});
 const finishUnconfirmed = () => {
    if (dead) return;
    vaultFinal = true; dead = true; stop = true;
    if (lease.active) lease.release();
    cancelAnimationFrame(raf); clearTimeout(timer);
    document.removeEventListener('visibilitychange', hidden);
    sound?.dispose(); end.disabled = true; select.hidden = true; if(versus)showPhase('vault',0,'');
    if(versus && cells[4]) cells[4].value.textContent='—';
    text.textContent = versus ? '1V1 – AFGEBROKEN' : 'CO-OP · AFGEBROKEN';
    status.textContent = 'Wedstrijd beëindigd · geen bevestigd gezamenlijk eindresultaat.';
    dialog.textContent = 'Kies TERUG voor een nieuwe wedstrijd.';
  };
  const loop=async()=>{if(dead)return;
    const now=performance.now(), elapsed=Math.max(0,(now-last)/1000);last=now;
    const s=sample();
    if(!lease.active){if(!stop)requestStop();}else lease.touch();
    if(dead)return;
    if(stop && stopWindow.expired(now)){finishUnconfirmed();return;}
 try {const a=reply?.players[power.id],b=reply?.players[cadence.id];const ownValue = versus || isPower ? s?.power : s?.cadence;
    const age = Math.max(0,now-lastReceived)+lastRoundTrip;
    const ownMeasured = typeof ownValue === 'number' && Number.isFinite(ownValue) && ownValue >= 0;
    const pair = !versus && ownMeasured ? freshCoopPair(reply,power.id,cadence.id,age) : null;
    const duelPair = versus && ownMeasured ? freshVersusPair(reply,power.id,cadence.id,age) : null;
    const fresh = versus ? duelPair!==null : pair!==null;
    if(!stop && (a?.stop || b?.stop)) requestStop();
 if(fresh&&!stop)lastHealthy=now;
 if(now-lastHealthy>=10000&&!stop)requestStop();
 if(host){
      if(stop||a?.stop||b?.stop){model.stop();duel.stop();}
      else if(versus)advanceVersusHost(duel,elapsed,duelPair);
      else advanceCoopHost(model,elapsed,pair);
      state=snapshot(false);
    }
 const sentAt = performance.now();
    reply=await exchange(room.code,room.startsAt!,{power:stop?null:s?.power??null,cadence:stop?null:s?.cadence??null,choice:stop?null:choice,stop},host?state:null);
    const receivedAt = performance.now(); lastRoundTrip=receivedAt-sentAt; lastReceived=receivedAt;
    if(dead)return;
    if(reply.state?.phase!=='finished' && !stop && (reply.players[power.id]?.stop || reply.players[cadence.id]?.stop)) requestStop();
    state=reply.state;const v=state;
    const waiting = versus ? !freshVersusPair(reply,power.id,cadence.id,lastRoundTrip) : !freshCoopPair(reply,power.id,cadence.id,lastRoundTrip);
    const duelResult = versus && v?.phase==='finished' ? versusResult(v) : null;
    if(!v)status.textContent=stop?'Samen stoppen…':'Wachten op de gezamenlijke kluisstatus…';
    if(v){sound?.update(v.phase==='warmup',v.alarms,v.round,v.phase==='finished');if(v.round!==round){round=v.round;choice=null;}if(!versus&&!isPower&&lease.active){const target=Math.round(cadence.ftp*cadenceSettings[v.difficulty].erg/100);if(target!==lastTarget){lease.setTargetPower(target);lastTarget=target;}}text.textContent=`${v.phase.toUpperCase()} · Kluis ${v.round} · ${Math.ceil(v.remaining)} s · ${vaultDifficulties[v.difficulty]} · Alarm ${v.alarms}/3 · Buit $${v.money} · per speler $${Math.floor(v.money/2)}`;status.textContent=`${power.name}: ${reply.players[power.id]?.power??'—'} W / ${model.band(v.difficulty)} W · ${cadence.name}: ${reply.players[cadence.id]?.cadence??'—'} rpm / ${v.target??'—'} rpm · Code ${v.step}/${v.steps} · ${v.progress.toFixed(1)} s${(waiting?' – MEETGEGEVENS ONTBREKEN':'')}`;dialog.textContent=v.phase==='warmup'?(isPower?'FIXER: Houd je vermogen in de zone. Je partner kraakt de code.':'FIXER: Volg de cadanscode. Je partner regelt het vermogen.'):'';if(versus){const c=v.round===1?power:cadence;const g=v.round===1?cadence:power;const scores=v.scores??[0,0];text.textContent=`${v.phase==='recovery'?(v.round===1?'HERSTEL · ROLWISSELING':'COOLING-DOWN'):v.phase.toUpperCase()} · Ronde ${v.round}/2 · ${Math.ceil(v.remaining)} s · Deur ${Math.round(v.opening)}%`;status.textContent=`${c.name} (Kraker) · ${reply.players[c.id]?.power??'—'} W | ${g.name} (Bewaker) · ${reply.players[g.id]?.power??'—'} W · ${power.name}: $${scores[0]} | ${cadence.name}: $${scores[1]}${(waiting?' – MEETGEGEVENS ONTBREKEN':'')}`;dialog.textContent=v.phase==='warmup'?'FIXER: Fiets harder dan je tegenstander, relatief aan je FTP. Na ronde 1 wisselen de rollen.':v.phase==='finished'?(duelResult?.kind==='completed'?(duelResult.winner===null?'Gelijkspel':`Hoogste buit: ${duelResult.winner===0?power.name:cadence.name}`):duelResult?.kind==='aborted'?'Duel afgebroken – geen winnaar.':'Geen bevestigd gezamenlijk eindresultaat.'):'';}if(!versus&&v.phase==='recovery'){const other=reply.players[isPower?cadence.id:power.id]?.choice;dialog.textContent=`Jouw keuze: ${choice===null?'geen':vaultDifficulties[choice]} · Partner: ${other==null?'geen':vaultDifficulties[other]} · Volgende: ${vaultDifficulties[agreedChoice(choice,other??null,v.difficulty)]}`;}const a=reply.players[power.id],b=reply.players[cadence.id];const fmt=(n:number|null|undefined,unit:string)=>n==null?'—':Math.round(n)+' '+unit;
 if(v.phase==='vault'){
 const seconds=Math.max(0,(reply.now-room.startsAt!)/1000);
 const say=(key:string,lines:string[],urgent=false)=>fixer.update(seconds,key,lines,urgent,10);
 if(roundSeen!==v.round){roundSeen=v.round;alarmSeen=0;codeSeen=0;openingSeen=0;noticeUntil=0;}
 if(!versus&&v.alarms>alarmSeen){noticeKey='alarm-'+v.round+'-'+v.alarms;noticeText='🚨 FIXER: Alarm '+v.alarms+'! Vermogensspeler terug naar de zone.';noticeUntil=seconds+3;}
 else if(!versus&&v.opening>=100&&openingSeen<100){noticeKey='open-'+v.round;noticeText='🔓 FIXER: Samen de kluis geopend!';noticeUntil=seconds+4;}
 else if(!versus&&v.step>codeSeen){noticeKey='code-'+v.round+'-'+v.step;noticeText='🔓 FIXER: Codestap voltooid. Op naar de volgende.';noticeUntil=seconds+3;}
 alarmSeen=v.alarms;codeSeen=v.step;openingSeen=v.opening;
 const range=model.band(v.difficulty).split('–').map(Number), tolerance=cadenceSettings[v.difficulty].tolerance;
 const valid=!!(a&&b&&reply.now-a.at<2000&&reply.now-b.at<2000&&measured(a.power)&&(versus?measured(b.power):measured(b.cadence)));
 if(waiting||!valid)dialog.textContent=say('paused',['📢 FIXER: Wachten op actuele meetgegevens.'],true);
 else if(versus){const cracker=(v.round===1)===isPower,own=(isPower?a?.power:b?.power)??0,other=(isPower?b?.power:a?.power)??0,delta=own/(isPower?power.ftp:cadence.ftp)-other/(isPower?cadence.ftp:power.ftp);
 dialog.textContent=delta>.05?say('ahead-'+v.round,[cracker?'🎙️ FIXER: Je hebt meer relatief vermogen; de deur opent.':'🎙️ FIXER: Je hebt meer relatief vermogen; de deur sluit.','🎙️ FIXER: Je hebt momenteel de overhand.']):delta<-.05?say('behind-'+v.round,[cracker?'🎙️ FIXER: De bewaker levert relatief meer vermogen.':'🎙️ FIXER: De kraker levert relatief meer vermogen.','🎙️ FIXER: De tegenstander heeft de overhand.']):say('equal-'+v.round,['🎙️ FIXER: Jullie vermogens liggen dicht bij elkaar.']);}
 else if(seconds<noticeUntil)dialog.textContent=say(noticeKey,[noticeText],true);
 else if(measured(a?.power)&&a.power>(range[1]??Infinity))dialog.textContent=say('high',[isPower?'🚨 FIXER: Vermogen omlaag, voorkom alarm.':'🚨 FIXER: Je partner rijdt boven de vermogenszone.'],true);
 else if(measured(a?.power)&&a.power<(range[0]??0))dialog.textContent=say('low',[isPower?'🎙️ FIXER: Verhoog je vermogen naar de zone.':'🎙️ FIXER: Je partner rijdt onder de vermogenszone.']);
 else if(v.target!==null&&v.step<v.steps&&measured(b?.cadence)&&Math.abs(b.cadence-v.target)>tolerance)dialog.textContent=say(b.cadence<v.target?'cadLow':'cadHigh',[isPower?'🎙️ FIXER: Je partner zoekt de cadanscode. Houd jouw vermogen vast.':b.cadence<v.target?'🎙️ FIXER: Verhoog je cadans naar het doel.':'🎙️ FIXER: Verlaag je cadans naar het doel.']);
 else dialog.textContent=say('good',['🎙️ FIXER: Samen in de zone. Houd dit vast.','🎙️ FIXER: Goed teamwork.']);
 }
 const rows=versus?[[ 'TIJD',Math.ceil(v.remaining)+' s'],[power.name+(v.round===1?' · KRAKER':' · BEWAKER'),fmt(a?.power,'W')],[cadence.name+(v.round===1?' · BEWAKER':' · KRAKER'),fmt(b?.power,'W')],['DEUR',Math.round(v.opening)+'%'],['JOUW BUIT',duelResult&&duelResult.kind!=='completed'?'—':'$'+(v.scores?.[isPower?0:1]??0)]]:[['TIJD',Math.ceil(v.remaining)+' s'],[power.name+' · W',fmt(a?.power,'W')],[cadence.name+' · RPM',fmt(b?.cadence,'rpm')],['DOEL RPM',fmt(v.target,'rpm')],['BUIT','$'+v.money]];
 cells.forEach((c,i)=>{c.label.textContent=rows[i]?.[0]??'';c.value.textContent=rows[i]?.[1]??'';});
 indicators.forEach((e,i)=>{e.classList.toggle('active',!versus&&i<v.alarms);e.setAttribute('aria-label','Alarm '+(i+1)+': '+(!versus&&i<v.alarms?'aan':'uit'));});
 text.textContent=(versus?'1V1':'CO-OP')+' · '+v.phase.toUpperCase()+' · '+(versus?'Ronde '+v.round+'/2':'Kluis '+v.round+' · '+vaultDifficulties[v.difficulty]);
 if(!versus){status.textContent='Doel vermogen: '+model.band(v.difficulty)+' W · Code '+v.step+'/'+v.steps+' · '+v.progress.toFixed(1)+' s · Jouw aandeel $'+Math.floor(v.money/2)+(waiting?' · MEETGEGEVENS ONTBREKEN':'');const range=model.band(v.difficulty).split('–').map(Number);const tone=(n:number|null|undefined,lo:number,hi:number,margin:number)=>n==null?'neutral':n>=lo&&n<=hi?'good':n>=lo-margin&&n<=hi+margin?'near':'bad';if(cells[1])cells[1].value.dataset.tone=v.phase==='vault'?tone(a?.power,range[0]??0,range[1]??0,power.ftp*.1):'neutral';if(cells[2])cells[2].value.dataset.tone=v.phase==='vault'&&v.target!==null?tone(b?.cadence,v.target-cadenceSettings[v.difficulty].tolerance,v.target+cadenceSettings[v.difficulty].tolerance,cadenceSettings[v.difficulty].tolerance):'neutral';}
 select.hidden=versus||v.phase!=='recovery';select.querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',String(choice===i)));stage.style.backgroundImage=`url(${root}vault-room-0${v.difficulty%3+1}.webp)`;door.src=root+`door-frames/vault-door-${String(doorFrame(v.opening)).padStart(2,'0')}.webp`;showPhase(duelResult&&duelResult.kind!=='completed'?'vault':v.phase,v.remaining,versus?`Jouw buit $${v.scores?.[isPower?0:1]??0} – ${dialog.textContent}`:`Samen $${v.money} – Jouw aandeel $${Math.floor(v.money/2)} – Kluizen ${v.round}`);
    if(v.phase==='finished'){
      vaultFinal=true;dead=true;document.removeEventListener('visibilitychange',hidden);select.hidden=true;
      cancelAnimationFrame(raf);clearTimeout(timer);if(lease.active)lease.release();end.disabled=true;
      if(!versus)dialog.textContent=`Samen verdiend: $${v.money} – Jouw aandeel: $${Math.floor(v.money/2)} – Kluizen geprobeerd: ${v.round}`;
      else if(duelResult?.kind==='completed'){
        status.textContent=`${power.name}: $${duelResult.scores[0]} | ${cadence.name}: $${duelResult.scores[1]}`;
        dialog.textContent+=` – Jouw buit: $${duelResult.scores[isPower?0:1]}`;
      }else{
        text.textContent='1V1 – AFGEBROKEN';
        status.textContent=duelResult?.kind==='aborted'?'Bevestigde stop – geen officiële wedstrijduitslag.':'Geen bevestigd gezamenlijk eindresultaat.';
      }
      return;
    }}
 }catch(e){
    if(dead)return;
    if(e instanceof MatchRejectedError){finishUnconfirmed();return;}
    if(stop){
      reply=null;
      if(stopWindow.expired(performance.now())){finishUnconfirmed();return;}
      status.textContent='Samen stoppen · wachten op bevestiging…';
    }else{
    dialog.textContent='📢 FIXER: Verbinding onderbroken.';status.textContent='Verbinding onderbroken · '+String(e);reply=null;if(performance.now()-lastHealthy>=10000){requestStop();finishUnconfirmed();return;}}}
    if(stop){if(stopWindow.expired(performance.now())){finishUnconfirmed();return;}status.textContent='Samen stoppen · wachten op bevestiging…';}
    if(!dead)timer=setTimeout(()=>void loop(),250);};let lastReceived=0;let raf=0;const animate=(t:number)=>{if(dead)return;const dt=Math.min(100,t-animationAt);animationAt=t;for(const e of stage.querySelectorAll<HTMLElement>('[data-player]')){const key=e.dataset.player!;const rpm=reply?.players[key]?.cadence??0;const phase=((animation.get(key)??0)+Math.max(0,rpm)*dt/60000*8)%8;animation.set(key,phase);const f=Math.floor(phase);e.style.backgroundPosition=`${f%4*100/3}% ${Math.floor(f/4)*100}%`;}if(state?.phase!=='finished')raf=requestAnimationFrame(animate);};raf=requestAnimationFrame(animate);const hidden=()=>{if(document.hidden&&!dead)requestStop();};document.addEventListener('visibilitychange',hidden);void loop();return()=>{sound?.dispose();document.removeEventListener('visibilitychange',hidden);dead=true;cancelAnimationFrame(raf);clearTimeout(timer);if(lease.active)lease.release();if(!vaultFinal)void exchange(room.code,room.startsAt!,{power:null,cadence:null,choice:null,stop:true},null).catch(()=>{});};
}

