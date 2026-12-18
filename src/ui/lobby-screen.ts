import type { Screen } from '../core/router';
import { LocalLobby } from '../services/multiplayer/local';
import type { Command, GameId, Room, Trainer } from '../services/multiplayer/lobby';
interface Options { game: GameId; name: string; ftp: number; trainer: () => Trainer; connect: () => Promise<void>; back: () => void; invite?: string }
export function lobbyScreen(o: Options): Screen<void> {
  const id = crypto.randomUUID(); const backend = new LocalLobby(id, o.game);
  let code = '', room: Room | null = null, off: (() => void) | undefined, timer: ReturnType<typeof setInterval> | undefined, closed = false, busy = false;
  let send: (cmd: Command) => Promise<void>;
  return { id: 'multiplayer-lobby', mount() {
    const page = document.createElement('section'); page.className = 'screen settings gtb-lobby';
    const node = (tag: string, text: string) => { const e = document.createElement(tag); e.textContent = text; return e; };
    const button = (text: string, action: () => void) => { const b = document.createElement('button'); b.textContent = text; b.onclick = action; return b; };
    const msg = node('p', ''); msg.setAttribute('role','status'); const body = node('div','');
    page.append(node('h2', 'MULTIPLAYER · ' + o.game.toUpperCase()), node('p','LOKALE TESTLOBBY · twee tabbladen op hetzelfde apparaat. Online wedstrijden volgen later.'), msg, body, button('← TERUG', o.back));
    const render = () => {
      if (closed) return; body.replaceChildren();
      if (!room) {
        const input = document.createElement('input'); input.placeholder = 'KAMERCODE'; input.maxLength = 6; input.value = o.invite ?? ''; input.setAttribute('aria-label','Kamercode');
        body.append(button('KAMER MAKEN', () => { const bytes = crypto.getRandomValues(new Uint8Array(6)); code = Array.from(bytes, b => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'[b % 36]).join(''); void enter('create'); }), input, button('DEELNEMEN', () => { code = input.value.trim().toUpperCase(); void enter('join'); })); return;
      }
      const r = room; const me = r.players.find(p => p.id === id); if (!me) return;
      body.append(node('h3', 'KAMER ' + r.code), button('UITNODIGING KOPIEREN', () => { const url = new URL(location.href); url.searchParams.set('room', r.code); url.searchParams.set('game', o.game); void navigator.clipboard.writeText(url.href).then(() => { msg.textContent = 'Link gekopieerd.'; }, () => { msg.textContent = url.href; }); }));
      for (const p of r.players) body.append(node('p', `${p.name} · FTP ${p.ftp} W · ${p.trainer === 'real' ? 'Trainer' : p.trainer === 'simulator' ? 'Simulator' : 'Niet verbonden'} · ${p.ready ? 'GEREED' : 'WACHT'}${p.id === r.host ? ' · HOST' : ''}`));
      if (r.host === id) {
        body.append(button(r.settings.simulator ? 'SIMULATOR TOEGESTAAN' : 'SIMULATOR NIET TOEGESTAAN', () => void send({type:'settings',settings:{...r.settings,simulator:!r.settings.simulator}})));
        if (o.game === 'vluchten') for (const duration of [5,10,15,20]) { const b = button(`${duration} MIN${duration === r.settings.duration ? ' ✓' : ''}`, () => void send({type:'settings',settings:{...r.settings,duration}})); body.append(b); }
      }
      body.append(button('TRAINER VERBINDEN', () => { void o.connect().then(() => send({type:'trainer',trainer:o.trainer()})).catch(e => { msg.textContent = String(e); }); }), button(me.ready ? 'NIET GEREED' : 'GEREED', () => void send({type:'ready',ready:!me.ready})));
      if (r.host === id) { const start = button('TEST COUNTDOWN', () => void send({type:'start'})); start.disabled = r.players.length !== 2 || !r.players.every(p => p.ready) || (r.startsAt !== null && r.startsAt > Date.now()); body.append(start); }
      if (r.startsAt !== null) { const countdown = node('h3',''); countdown.dataset.countdown = String(r.startsAt); body.append(countdown); }
    };
    send = async cmd => { if (busy || closed) return; busy = true; try { const reply = await backend.request(code,cmd); if (!closed) { room = reply.room; msg.textContent = ''; render(); } } catch(e) { if (!closed) msg.textContent = String(e); } finally { busy = false; } };
    const enter = async (type: 'create' | 'join') => { await send({type,name:o.name,ftp:o.ftp}); if (closed || !room) return; off?.(); off = backend.watch(code, reply => { room = reply.room; render(); }); await send({type:'trainer',trainer:o.trainer()}); };
    timer = setInterval(() => { const c = body.querySelector<HTMLElement>('[data-countdown]'); if (c) { const left = Math.ceil((Number(c.dataset.countdown)-Date.now())/1000); c.textContent = left > 0 ? String(left) : 'START · countdown-test voltooid'; } const me = room?.players.find(p => p.id === id); if (me && me.trainer !== o.trainer()) void send({type:'trainer',trainer:o.trainer()}); }, 250);
    render(); return page;
  }, onLeave() { closed = true; off?.(); if (timer !== undefined) clearInterval(timer); if (code) void backend.request(code,{type:'leave'}).catch(() => {}); } };
}
