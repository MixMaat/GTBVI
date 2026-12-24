import { MATCH_SECONDS, phaseAt, type MatchExchange, type MatchSample, type MatchPlayer } from '../services/multiplayer/sprint-match';
import type { Room } from '../services/multiplayer/lobby';
import { drawScenery } from './scenery';
import { scenerySpeed, riderGap, pedalFrame } from './multiplayer-sprint-motion';
import './multiplayer-sprint.css';
import './routes.css';
import './ritscherm.css';

// Own animation clocks and sprite sheets: no shared mutable singleplayer state.
export function mountMultiplayerSprint(root: HTMLElement, room: Room, id: string, exchange: MatchExchange, sample: () => MatchSample | null, serverNow: () => number, onAbort: () => void, simulator?: () => HTMLElement): () => void {
  const start = room.startsAt!;
  const me = room.players.find(p => p.id === id)!;
  const rival = room.players.find(p => p.id !== id)!;
  let syncedAt = serverNow(), syncedLocal = performance.now();
  let stopped = false, timer: ReturnType<typeof setTimeout> | undefined, players: MatchPlayer[] = [], lastOk = performance.now();
  let raf = 0, lastFrame = performance.now(), offset = 0, ownPhase = 0, rivalPhase = 0, gap = 0;
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text = '') => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };
  const view = el('div','sprint8-view mp-sprint-view'), race = el('div','s8-race');
  const canvas = el('canvas','s8-scene'); canvas.width = 1280; canvas.height = 720;
  const links = el('div','s8-links'), title = el('div','s8-fase-groot'), status = el('div','s8-fase-klein'); status.setAttribute('role','status'); links.append(title,status);
  const tiles = el('div','s8-tegels');
  const tile = (name: string) => { const t = el('div','s8-tegel'), v = el('b','','—'); t.append(el('span','',name),v); tiles.append(t); return v; };
  const score = tile('SPRINTAFSTAND · JIJ / TEGENSTANDER'), time = tile('FASE'), power = tile('VERMOGEN'), target = tile(`DOEL % FTP · FTP ${me.ftp}`), cadence = tile('CADANS');
  const opponent = el('div','s8-verhaal'), message = el('div','s8-msg'), timeline = el('div','s8-tijdlijn'), marker = el('div','s8-mark');
  const segment = (kind: string, length: number) => { const d = el('div',`s8seg s8-${kind}`); d.style.flex = String(length); timeline.append(d); };
  segment('w',150); for(let i=0;i<8;i++){segment('s',30); if(i<7) segment('r',90);} segment('c',150); timeline.append(marker);
  race.append(canvas,links,tiles,message,opponent,timeline); view.append(race); root.replaceChildren(view);
  if(simulator && me.trainer === 'simulator') { const controls = el('div','s8-radio'); const details = el('details','gtb-simulator-tools'); details.append(el('summary','','SIMULATORBEDIENING'),simulator()); controls.append(details); race.append(controls); }
  const ownSheet = new Image(), rivalSheet = new Image(); ownSheet.src = new URL('../assets/sprites/cyclist-player-pedals.webp',import.meta.url).href; rivalSheet.src = new URL('../assets/sprites/cyclist-maya-pedals.webp',import.meta.url).href;
  const stop = () => { stopped = true; if(timer !== undefined) clearTimeout(timer); cancelAnimationFrame(raf); };
  const abort = (text: string) => { stop(); status.textContent = text; onAbort(); };
  const draw = (now: number) => {
    if(stopped) return;
    const dt = Math.min(.1,Math.max(0,(now-lastFrame)/1000)); lastFrame=now;
    const elapsed = Math.max(0,(syncedAt+now-syncedLocal-start)/1000), phase = phaseAt(elapsed);
    const a = players.find(p=>p.id===id), b = players.find(p=>p.id===rival.id), local = sample();
    const watts = local?.power ?? a?.power ?? 0, rpm = local?.cadence ?? a?.cadence ?? 0;
    const round = Math.max(0,Math.min(7,phase.round ? phase.round-1 : Math.floor((elapsed-150)/120)));
    const da = a?.distances[round] ?? 0, db = b?.distances[round] ?? 0;
    title.textContent = phase.round ? `RONDE ${phase.round}/8 · ${phase.label.toUpperCase()}` : phase.label.toUpperCase();
    time.textContent = `${Math.ceil(phase.remaining)} s`; power.textContent = `${Math.round(watts)} W`; cadence.textContent = `${Math.round(rpm)} rpm`;
    target.textContent = `${phase.label==='Sprint'||phase.label==='Voorbereiden' ? Math.round(150+35*(Math.max(1,phase.round)-1)/7) : phase.label==='Warming-up'?57:50}%`;
    score.textContent = `${da.toFixed(1)} / ${db.toFixed(1)} m`; opponent.textContent = `${me.name} · ${rival.name}: ${b?.power ?? 0} W · ${b?.cadence ?? 0} rpm`;
    marker.style.left = `${Math.min(100,elapsed/MATCH_SECONDS*100)}%`; message.textContent = phase.label==='Voorbereiden' ? `START OVER ${Math.ceil(phase.remaining)} s` : '';
    const sprint = phase.label === 'Sprint';
    offset += dt*scenerySpeed(rpm,sprint); ownPhase=pedalFrame(ownPhase,rpm,dt); rivalPhase=pedalFrame(rivalPhase,b?.cadence??0,dt);
    power.style.color = watts >= me.ftp*Number.parseInt(target.textContent ?? '0')/100 ? '#5dff7a' : '#ff4d4d';
    cadence.style.color = rpm >= (sprint?95:phase.label==='Herstel'?75:phase.label==='Cooling-down'?80:85) ? '#5dff7a' : '#ff4d4d';
    gap += (riderGap(da,db,sprint)-gap)*Math.min(1,dt*5);
    const g=canvas.getContext('2d'); if(g){ const w=1280,h=720,ty=h*.43,th=h*.34; g.clearRect(0,0,w,h); if(!drawScenery(g,w,h,ty,ty+th,offset,true)){g.fillStyle='#190b32';g.fillRect(0,0,w,h);g.fillStyle='#41434c';g.fillRect(0,ty,w,th);}
      const rider=(im:HTMLImageElement,x:number,y:number,frame:number,name:string)=>{if(im.complete&&im.naturalWidth===1536&&im.naturalHeight===768){const f=Math.floor(frame);g.save();g.translate(x,y);g.scale(-1,1);g.drawImage(im,(f%4)*384,Math.floor(f/4)*384,384,384,-75,-150,150,150);g.restore();}g.font='bold 24px sans-serif';g.textAlign='center';g.textBaseline='top';g.lineWidth=5;g.strokeStyle='#10091b';g.strokeText(name,x,y+3,220);g.fillStyle='#fff';g.fillText(name,x,y+3,220);};
      rider(rivalSheet,640+gap,ty+th*.38,rivalPhase,rival.name);rider(ownSheet,640,ty+th*.91,ownPhase,me.name);
    }
    raf=requestAnimationFrame(draw);
  };
  const tick = async () => {
    if(stopped) return;
    const current=sample();
    try {
      const reply=await exchange(room.code,start,current??{power:0,cadence:null,speed:null}); if(stopped)return;
      syncedAt=reply.now; syncedLocal=performance.now(); players=reply.players; lastOk=performance.now();
      const other=players.find(p=>p.id===rival.id);
      status.textContent=!current?'Wachten op trainergegevens…':!other||reply.now-other.at>10000?'Wachten op tegenstander…':'Online · live wedstrijd';
      if(reply.now-(other?.at??start)>30000){abort('Tegenstander niet meer verbonden.');return;}
      if(reply.now>=start+MATCH_SECONDS*1000){stop();status.textContent='Training voltooid.';return;}
    } catch(e){if(stopped)return;status.textContent=String(e);if(performance.now()-lastOk>30000){abort('Wedstrijdverbinding verloren: '+String(e));return;}}
    timer=setTimeout(()=>void tick(),500);
  };
  raf=requestAnimationFrame(draw); void tick(); return stop;
}
