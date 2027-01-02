import { DynamicDialogue, measured } from '../core/dynamic-dialogue';
import { onlineSpeed, speedText } from './sprint8-speed';
import { prijzen, dollars } from '../games/sprint8/geld';
import { MATCH_SECONDS, phaseAt, validSprintSample, settledSprintRounds, sprintMatchFinished, sprintEndMs, type MatchExchange, type MatchSample, type MatchPlayer } from '../services/multiplayer/sprint-match';
import { MATCH_REPLY_LIMIT_MS } from '../services/multiplayer/match-safety';
import { MatchRejectedError } from '../services/multiplayer/match-rejection';
import type { Room } from '../services/multiplayer/lobby';
import { riderBadge, riderSheet, sprintRivalRiderId } from './rider-choice';
import { drawScenery } from './scenery';
import { SprintRoadMarkers } from './sprint-road-markers'; // MP-04d3b
import { SprintRpcPacer, SPRINT_RPC_NORMAL_MS } from '../services/multiplayer/sprint-rpc-delay';
// MP-04d2: Sprint 8 never creates or draws road traffic
import type { PresentationTelemetry } from '../services/multiplayer/presentation-telemetry';
import { showRecentDialogue } from './recent-dialogue';
import { sceneryPreference, sceneryTravelOffset } from './scenery-627';
import { scenerySpeed, riderGap, pedalFrame, recoveryGap, clockText } from './multiplayer-sprint-motion';
import './multiplayer-sprint.css';
import './routes.css';
import './ritscherm.css';

// Own animation clocks and sprite sheets: no shared mutable singleplayer state.
export function mountMultiplayerSprint(root: HTMLElement, room: Room, id: string, exchange: MatchExchange, sample: () => MatchSample | null, serverNow: () => number, onAbort: () => void, simulator?: () => HTMLElement, appearance?: string, trainer?: () => string, telemetry?: PresentationTelemetry): () => void {
  const start = room.startsAt!;
  const me = room.players.find(p => p.id === id)!;
  const rival = room.players.find(p => p.id !== id)!;
  let matchClock = serverNow();
  let stopped = false, completed = false, timer: ReturnType<typeof setTimeout> | undefined, players: MatchPlayer[] = [], lastOk = performance.now() + Math.max(0, start - matchClock);
  let raf = 0, lastFrame = performance.now(), offset = 0, ownPhase = 0, rivalPhase = 0, gap = 0, exitGap = 0, wasSprint = false, recoveryAt = 0;
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = '') => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };
  const view = el('div','sprint8-view mp-sprint-view'), race = el('div','s8-race');
  const canvas = el('canvas','s8-scene'); canvas.width = 1280; canvas.height = 720;
  const links = el('div','s8-links'), title = el('div','s8-fase-groot'), status = el('div','s8-fase-klein'); status.setAttribute('role','status'); links.append(title,status);
  const tiles = el('div','s8-tegels');
  const tile = (name: string) => { const t = el('div','s8-tegel'), v = el('b','','—'); t.append(el('span','',name),v); tiles.append(t); return v; };
  const score = tile('GELD · JIJ / TEGENSTANDER'), time = tile('FASE'), power = tile('VERMOGEN'), target = tile(`DOEL % FTP · FTP ${me.ftp}`), cadence = tile('CADANS');
  const speed = tile('SNELHEID'); speed.parentElement!.classList.add('s8-speed');
  const opponent = el('div','s8-verhaal'), message = el('div','s8-msg'), timeline = el('div','s8-tijdlijn'), marker = el('div','s8-mark');
  const segment = (kind: string, length: number) => { const d = el('div',`s8seg s8-${kind}`); d.style.flex = String(length); timeline.append(d); };
  segment('w',150); for(let i=0;i<8;i++){segment('s',30); if(i<7) segment('r',90);} segment('c',150); timeline.append(marker);
  const countdown = el('div','gtb-start-countdown');
  const payout = el('div','s8-uitbetaling'), payoutTitle=el('div','s8-uitbetaling-titel'), payoutMoney=el('div','s8-uitbetaling-geld'), payoutInfo=el('div','s8-uitbetaling-info'), bills=el('div','s8-biljetten');
  payout.hidden=true; payout.append(payoutTitle,payoutMoney,payoutInfo,bills); tiles.append(payout);
  const dialogue = new DynamicDialogue();
  const results = new Map<number, ReturnType<typeof prijzen>>();
  const roadMarkers = new SprintRoadMarkers();
  const rpcPacer = new SprintRpcPacer();
  race.append(countdown,canvas,links,tiles,message,opponent,timeline); view.append(race); root.replaceChildren(view);
  let simControls: HTMLElement | undefined;
  if(simulator && trainer?.() === 'simulator') { const controls = el('div','s8-radio'); const details = el('details','gtb-simulator-tools'); details.append(el('summary','','SIMULATORBEDIENING'),simulator()); controls.append(details); race.append(controls); simControls=controls; }
  const ownSheet = new Image(), rivalSheet = new Image(); ownSheet.src = riderSheet(appearance ?? me.rider); rivalSheet.src = riderSheet(sprintRivalRiderId(rival.rider));
  const ownInfo=el('span',''), rivalInfo=el('span',''), liveLine=el('div','mp-sprint-dialogue'); opponent.append(riderBadge(appearance ?? me.rider),ownInfo,riderBadge(sprintRivalRiderId(rival.rider)),rivalInfo,liveLine);
  const stop = () => { stopped = true; if(timer !== undefined) clearTimeout(timer); cancelAnimationFrame(raf); };
  const abort = (text: string) => { if(stopped)return; stop(); payout.hidden=true; status.textContent = text; onAbort(); };
  const getSample = () => { const s=sample(); return validSprintSample(s) ? s : null; };
  const money = () => {let own=0,other=0;for(const r of results.values()){own+=r.score;other+=r.tegen;}return {own,other};};
  // Keep the original result panel and labels. Only the condition under which
  // they may display a final result changes; no new widgets or controls.
  const showFinalResult = () => {
    const {own,other}=money();
    score.textContent=`${dollars(own)} / ${dollars(other)}`;
    payout.hidden=false; payoutTitle.textContent='TRAINING VOLTOOID'; payoutMoney.textContent=score.textContent;
    payoutInfo.textContent=own===other?'GELIJKSPEL':own>other?'GEWONNEN!':`${rival.name} WINT`;
  };
  // Only a verified server reply can end the match. End RPC traffic but retain
  // the existing presentation/navigation lifecycle until the user leaves.
  const finish = () => {
    completed=true; matchClock=Math.max(matchClock,start+MATCH_SECONDS*1000);
    countdown.hidden=true; title.textContent='AFGELOPEN'; status.textContent='Training voltooid.';
    time.textContent='0:00'; marker.style.left='100%'; message.textContent='';
    showFinalResult();
    // Keep the existing per-round local result format, but write only after
    // completion (no official profile balance or new reward ledger).
    for(const [n,r] of results)try{localStorage.setItem(`gtbvi.mp.reward.${id}.${room.code}.${start}.${n}`,JSON.stringify(r));}catch{/* optional local record */}
  };
  const draw = (now: number) => {
    if(stopped) return;
    const dt = Math.min(.1,Math.max(0,(now-lastFrame)/1000)); lastFrame=now;
    // Use the common conservative server clock from MP-04a, never re-anchor
    // the visual phase backwards to the arrival time of an individual RPC.
    matchClock=Math.max(matchClock,serverNow());
    const raw = (matchClock-start)/1000, elapsed = Math.max(0,raw), phase = phaseAt(elapsed);
    if(simControls) simControls.hidden = trainer?.() !== 'simulator';
    countdown.hidden = raw >= .8;
    if(!countdown.hidden){ const text = ['GTBVI','TBV','BIV','III','II','I','START!'][Math.max(0,Math.min(6,6-Math.ceil(-raw)))]!; if(countdown.textContent!==text) countdown.replaceChildren(...Array.from(text,c=>el('span',text==='START!'?'cstart':'GTB'.includes(c)?'cgtb':'civ',c))); }
    const a = players.find(p=>p.id===id), b = players.find(p=>p.id===rival.id), local = getSample();
    const peer = raw >= 0 && phase.label !== 'Afgelopen' ? telemetry?.select(b, matchClock, now) ?? b : b;
    const displayPeer = peer && (completed || matchClock-peer.at<2000) ? peer : undefined;
    const watts = local?.power ?? 0, rpm = local?.cadence ?? 0;
    const round = Math.max(0,Math.min(7,phase.round ? phase.round-1 : Math.floor((elapsed-150)/120)));
    const da = a?.distances[round] ?? 0, db = b?.distances[round] ?? 0;
    title.textContent = phase.round ? `RONDE ${phase.round}/8 · ${phase.label.toUpperCase()}` : phase.label.toUpperCase();
    time.textContent = clockText(phase.remaining); power.textContent = local ? `${Math.round(watts)} W` : '- W'; cadence.textContent = local?.cadence != null ? `${Math.round(rpm)} rpm` : '- rpm';
    speed.textContent = speedText(local ? onlineSpeed(local.speed, local.cadence) : null);
    target.textContent = `${phase.label==='Sprint'||phase.label==='Voorbereiden' ? Math.round(150+35*(Math.max(1,phase.round)-1)/7) : phase.label==='Warming-up'?57:50}%`;
    const {own:ownMoney,other:rivalMoney}=money();
    score.textContent = `${dollars(ownMoney)} / ${dollars(rivalMoney)}`;
    const latest = Math.max(0,...results.keys());
    payout.hidden = !latest || elapsed >= 180+(latest-1)*120+15;
    if(phase.label==='Afgelopen'){
      if(completed)showFinalResult();
      else {payout.hidden=true;status.textContent='Wachten op bevestiging van alle acht sprints.';}
    }
     ownInfo.textContent = `${me.name} · ${local ? watts : '-'} W · `; rivalInfo.textContent = `${rival.name}: ${displayPeer?.power ?? '-'} W · ${displayPeer?.cadence ?? '-'} rpm`;
    const displaySource = !displayPeer ? 'none' : displayPeer === b ? 'rpc' : 'realtime';
    if (rivalInfo.dataset.source !== displaySource) rivalInfo.dataset.source = displaySource;
    marker.style.left = `${Math.min(100,elapsed/MATCH_SECONDS*100)}%`; message.textContent = phase.label==='Voorbereiden' ? phase.remaining<=3?String(Math.ceil(phase.remaining)):`STARTLIJN KOMT · ${clockText(phase.remaining)}` : phase.label==='Sprint' && (elapsed-150)%120<1?'START!':'';
    const sprint = phase.label === 'Sprint';
    const say=(key:string,lines:string[],urgent=false)=>dialogue.update(elapsed,key,lines,urgent,8);
    {const fresh=!!(a&&b&&local&&performance.now()-lastOk<2000&&matchClock-b.at<2000&&matchClock-a.at<2000);
      const line=raw<0?'🎙️ Wachten op de start.':phase.label==='Voorbereiden'?'🎙️ Bereid je voor op de sprint.':phase.label==='Afgelopen'?(completed?say('done',['🎙️ Wedstrijd afgerond.'],true):say('missing',['📢 Wachten op actuele meetgegevens.'],true)):phase.label==='Cooling-down'?say('cool',['🎙️ Fiets rustig uit.'],true):phase.label==='Warming-up'?say('warm',['🎙️ Zoek je ritme voor de eerste sprint.','🎙️ Bereid je rustig voor.'],true):!sprint?say('rest',['🎙️ Herstel voor de volgende ronde.','🎙️ Draai je benen los.'],true):!fresh?say('missing',['📢 Wachten op actuele meetgegevens.'],true):measured(local?.cadence)&&local.cadence<95?say('cad',['🎙️ Zoek je sprintcadans.','🎙️ Iets sneller rondtrappen.']):da<db-2?say('behind',['🎙️ Je ligt achter. Zoek gecontroleerd aansluiting.','🎙️ De tegenstander heeft een voorsprong.']):da>db+2?say('ahead',['🎙️ Je ligt voor! Houd je ritme vast.','🎙️ Je hebt een voorsprong.']):say('close',['🎙️ Wiel aan wiel!','🎙️ Het verschil is klein.']);showRecentDialogue(liveLine,line);}

    const roadDelta = dt*scenerySpeed(rpm,sprint); offset += roadDelta; ownPhase=pedalFrame(ownPhase,rpm,dt); rivalPhase=pedalFrame(rivalPhase,displayPeer?.cadence??0,dt);
    power.style.color = watts >= me.ftp*Number.parseInt(target.textContent ?? '0')/100 ? '#5dff7a' : '#ff4d4d';
    cadence.style.color = rpm >= (sprint?95:phase.label==='Herstel'?75:phase.label==='Cooling-down'?80:85) ? '#5dff7a' : '#ff4d4d';
    if(sprint&&a&&b&&local&&matchClock-b.at<2000&&matchClock-a.at<2000){gap += (riderGap(da,db,true)-gap)*Math.min(1,dt*5);}
    else if(!sprint){if(wasSprint){exitGap=gap;recoveryAt=now;} gap=recoveryGap(exitGap,(now-recoveryAt)/1000);}
    wasSprint=sprint;
    const g=canvas.getContext('2d'); if(g){ const w=1280,h=720,ty=h*.43,th=h*.34; g.clearRect(0,0,w,h);
      const environment=sceneryPreference('sprint8');
      const front=640-150*(379/384-.5);
      const visualTravel=roadMarkers.advance(elapsed, offset, now/1000, front, 16);
      // All Sprint 8 scenery travels right: both riders face left.
      if(!drawScenery(g,w,h,ty,ty+th,sceneryTravelOffset('sprint8',visualTravel),true,environment)){g.fillStyle='#190b32';g.fillRect(0,0,w,h);g.fillStyle='#41434c';g.fillRect(0,ty,w,th);}
      roadMarkers.draw(g, environment, w, ty, th, 16);
      const rider=(im:HTMLImageElement,x:number,y:number,frame:number)=>{if(im.complete&&im.naturalWidth===1536&&im.naturalHeight===768){const f=Math.floor(frame);g.save();g.translate(x,y);g.scale(-1,1);g.drawImage(im,(f%4)*384,Math.floor(f/4)*384,384,384,-75,-150,150,150);g.restore();}};
      rider(rivalSheet,640+gap,ty+th*.38,rivalPhase);rider(ownSheet,640,ty+th*.91,ownPhase);
    }
    raf=requestAnimationFrame(draw);
  };
  const tick = async () => {
    if(stopped || completed) return;
    if(serverNow()<start){timer=setTimeout(()=>void tick(),Math.max(10,start-serverNow()));return;}
    const current=getSample();
    const sentAt = performance.now();
    let nextDelay = SPRINT_RPC_NORMAL_MS;
    try {
      // Do not report a missing measurement as a real zero-watt sample.
      // The unchanged safety monitor will stop a prolonged gap.
      if(!current){
        rpcPacer.reset();status.textContent='Wachten op trainergegevens…';
        if(performance.now()-lastOk>=MATCH_REPLY_LIMIT_MS){abort('Geen actuele trainergegevens.');return;}
        timer=setTimeout(()=>void tick(),SPRINT_RPC_NORMAL_MS);return;
      }
      const reply=await exchange(room.code,start,current); if(stopped)return;
      const rounds=settledSprintRounds(reply,start,id,rival.id);
      // Completed server distances cannot subsequently change. Reject an
      // inconsistent snapshot instead of declaring different local winners.
      for(const {round,result} of rounds){const previous=results.get(round);if(previous&&(previous.afstand!==result.afstand||previous.tegenAfstand!==result.tegenAfstand))throw Error('Eerder bevestigd sprintresultaat gewijzigd.');}
      players=reply.players; lastOk=performance.now();
      const roundTripMs = lastOk - sentAt;
      const own=players.find(p=>p.id===id);
      for(const {round:n,result:r} of rounds){
        if(results.has(n))continue;
        results.set(n,r);
        payoutTitle.textContent=`SPRINT ${n} · ${r.winnaar==='jij'?'GEWONNEN!':r.winnaar==='gelijk'?'GELIJKSPEL':rival.name+' WINT'}`;
        payoutMoney.textContent=`JIJ +${dollars(r.score)} · TEGEN +${dollars(r.tegen)}`;
        payoutInfo.textContent=`JIJ ${r.afstand.toFixed(1)} m · TEGEN ${r.tegenAfstand.toFixed(1)} m`;
        bills.replaceChildren();for(let i=0;i<Math.min(24,Math.ceil(r.score/100));i++){const bill=el('span','s8-biljet',i%2?'$':'💵');bill.style.left=`${i*37%95}%`;bill.style.animationDelay=`${i*.045}s`;bills.append(bill);}
      }
      const other=players.find(p=>p.id===rival.id);
      status.textContent=!current?'Wachten op trainergegevens…':!other||reply.now-other.at>10000?'Wachten op tegenstander…':'Online · live wedstrijd';
      if(reply.now-(other?.at??start)>30000){abort('Tegenstander niet meer verbonden.');return;}
      if(sprintMatchFinished(reply,start,id,rival.id)){finish();return;}
      if(reply.now>=start+MATCH_SECONDS*1000)status.textContent='Wachten op bevestiging van alle acht sprints.';
      // Do not slow down during a sprint, near a boundary, or while a payout
      // still needs official samples from either rider. No safety clock is reset.
      let resultsCurrent = true;
      for (let n=1;n<=8;n++) if (reply.now >= sprintEndMs(start,n) && rounds.length<n) resultsCurrent = false;
      nextDelay = rpcPacer.next({ elapsedMs: reply.now-start, roundTripMs,
        ownAgeMs: own ? reply.now-own.at : Infinity,
        peerAgeMs: other ? reply.now-other.at : Infinity,
        localSamplePresent: current != null,
        realtimeFresh: telemetry?.hasFreshPeer(rival.id, reply.now, performance.now()) === true,
        resultsCurrent });
    } catch(e){rpcPacer.reset();if(stopped)return;status.textContent=String(e);if(e instanceof MatchRejectedError||performance.now()-lastOk>=MATCH_REPLY_LIMIT_MS){abort('Wedstrijdverbinding verloren: '+String(e));return;}}
    if (!stopped) timer=setTimeout(()=>void tick(),nextDelay);
  };
  raf=requestAnimationFrame(draw); void tick(); return stop;
}
