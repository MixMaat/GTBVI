import { MATCH_SECONDS, phaseAt, type MatchExchange, type MatchSample, type MatchPlayer } from '../services/multiplayer/sprint-match';
import type { Room } from '../services/multiplayer/lobby';
import playerImage from '../assets/sprites/cyclist-player.webp';
import opponentImage from '../assets/sprites/cyclist-opponent.webp';

export function mountMultiplayerSprint(root: HTMLElement, room: Room, id: string, exchange: MatchExchange, sample: () => MatchSample | null, serverNow: () => number, onAbort: () => void, simulator?: () => HTMLElement): () => void {
  const start = room.startsAt!;
  let syncedAt = serverNow(), syncedLocal = performance.now();
  let stopped = false, timer: ReturnType<typeof setTimeout> | undefined, players: MatchPlayer[] = [], lastOk = performance.now();
  const title = document.createElement('h2'), status = document.createElement('p'), track = document.createElement('div');
  status.setAttribute('role','status');
  root.replaceChildren(title, status, track);
  const rows = room.players.map(p => {
    const row = document.createElement('div'), label = document.createElement('p'), lane = document.createElement('div'), image = document.createElement('img');
    lane.style.cssText = 'position:relative;height:100px;background:#41434c;overflow:hidden;border-bottom:2px dashed #ddd';
    image.src = p.id === id ? playerImage : opponentImage; image.alt = ''; image.style.cssText = 'position:absolute;height:90px;max-width:35%;object-fit:contain;bottom:0;left:0;transition:left .45s linear';
    lane.append(image); row.append(label,lane); track.append(row); return { p, label, image };
  });
  if (simulator) root.append(simulator());
  const stop = () => { stopped = true; if (timer !== undefined) clearTimeout(timer); };
  const abort = (message: string) => { stop(); status.textContent = message; onAbort(); };
  const draw = () => {
    const elapsed = (syncedAt+performance.now()-syncedLocal-start)/1000, phase = phaseAt(elapsed);
    title.textContent = `${phase.label}${phase.round ? ` · ronde ${phase.round}/8` : ''} · ${Math.ceil(phase.remaining)} s`;
    for (const {p,label,image} of rows) {
      const data = players.find(x => x.id === p.id), distance = data?.distances[Math.max(0,phase.round-1)] ?? 0;
      label.textContent = `${p.name} · ${data?.power ?? 0} W · ${data?.cadence ?? '–'} rpm · ${data?.speed ?? '–'} km/u · ${distance.toFixed(1)} spelafstand`;
      image.style.left = `${Math.min(65, distance/8)}%`;
    }
  };
  const tick = async () => {
    if (stopped) return;
    const current = sample();
    if (!current) { status.textContent = 'Wachten op trainergegevens…'; if (performance.now()-lastOk > 10000) { abort('Wedstrijd afgebroken: geen trainergegevens.'); return; } timer = setTimeout(() => void tick(), 500); return; }
    try {
      const reply = await exchange(room.code,start,current); if (stopped) return;
      syncedAt = reply.now; syncedLocal = performance.now(); players = reply.players; lastOk = performance.now();
      const rival = players.find(p => p.id !== id);
      if ((rival && reply.now-rival.at > 10000) || (!rival && reply.now-start > 10000)) { abort('Tegenstander niet meer verbonden.'); return; }
      status.textContent = 'Online · live wedstrijd'; draw();
      if (reply.now >= start+MATCH_SECONDS*1000) { stop(); status.textContent = 'Training voltooid. Definitieve uitslagen volgen in 6.15b.'; return; }
    } catch (e) { if (stopped) return; status.textContent = String(e); if (performance.now()-lastOk > 10000) { abort('Wedstrijd afgebroken: verbinding verloren.'); return; } }
    timer = setTimeout(() => void tick(), 500);
  };
  draw(); void tick(); return stop;
}
