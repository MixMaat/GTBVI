import { mountChase } from './multiplayer-chase';
import { localChase } from '../services/multiplayer/chase';
import type { AudioEngine } from '../services/audio/engine';
import { mountCoop } from './multiplayer-vault';
import { localCoop } from '../services/multiplayer/vault-coop';
import type { ControlLeaseHandle } from '../types/game';
import { riderBadge, riderId } from './rider-choice';
import { checkMultiplayerDownloads, matchDownloadSelection } from './multiplayer-download-check'; // MP-05
import { peerIds, preparedFor, type PreparedMatch } from '../services/multiplayer/match-downloads';
import { mountMultiplayerSprint } from './multiplayer-sprint';
import { PresentationTelemetry } from '../services/multiplayer/presentation-telemetry';
import type { MatchTelemetrySample } from '../services/multiplayer/match-telemetry';
import { sprintMatchFinished, type MatchSample } from '../services/multiplayer/sprint-match';
import type { MatchSafety } from '../services/multiplayer/match-safety';
import { mountOnlineMatch } from './online-match-safety';
import type { Screen } from '../core/router';
import { onlineConfigured, onlineLobby } from '../services/multiplayer/online';
import { LocalLobby } from '../services/multiplayer/local';
import { vaultRoles, roleFor, type VaultRole, type Command, type GameId, type Room, type Trainer } from '../services/multiplayer/lobby';
interface Options { audio?:AudioEngine; lease?: (mode: "sim"|"erg")=>ControlLeaseHandle|null; game: GameId; name: string; ftp: number; rider?: string; trainer: () => Trainer; connect: () => Promise<void>; back: () => void; invite?: string; sample: () => MatchSample | null; simulator?: () => HTMLElement }
export function lobbyScreen(o: Options): Screen<void> {
  let id: string = crypto.randomUUID();
  let local = o.game !== 'sprint8' && new URLSearchParams(location.search).get('local') === '1';
  const roles = vaultRoles(o.game);
  let hostRole: VaultRole | undefined = roles?.[0];
  const roleLabel = (r: VaultRole | null) => r === 'power' ? 'Vermogen' : r === 'cadence' ? 'Cadans' : r === 'cracker' ? 'Kraker' : r === 'guard' ? 'Bewaker' : '';
  let offset = 0;
  let backend: import('../services/multiplayer/lobby').LobbyBackend = new LocalLobby(id, o.game);
  let code = '', room: Room | null = null, off: (() => void) | undefined, timer: ReturnType<typeof setInterval> | undefined, closed = false, busy = false;
  let matchStop: (() => void) | undefined;
  const downloadAbort = new AbortController();
  let prepared: (PreparedMatch & {selection: string}) | undefined;
  let send: (cmd: Command) => Promise<void>;
  return { id: 'multiplayer-lobby', mount() {
    const page = document.createElement('section'); page.className = 'screen settings gtb-lobby';
    const node = (tag: string, text: string) => { const e = document.createElement(tag); e.textContent = text; return e; };
    const button = (text: string, action: () => void) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.onclick = action; return b; };
    const msg = node('p', ''); msg.setAttribute('role','status'); const body = node('div','');
    const compatibility = node('p',''); compatibility.setAttribute('role','status');
    const assertPrepared = (r: Room) => {
      if (!preparedFor(prepared, r) || prepared?.selection !== matchDownloadSelection(o.game,r,o.rider)) throw Error('Wedstrijd niet voorbereid voor deze GTBVI-build. Kies TERUG en meld je in een nieuwe kamer gereed.');
    };
    const online = onlineLobby(o.game, e => { msg.textContent = String(e); });
    // MP-04a: local test lobbies keep the existing clock. Online starts never use local wall time.
    const gameNow = () => local ? Date.now()+offset : online.backend.serverNow(code) ?? 0;
    // MP-03b: one local safety lifecycle for all online games, not local test rooms.
    const mountProtected = (r: Room, run: (safety: MatchSafety | null, confirm: () => Promise<void>) => () => void, allowCountdown = false, onTelemetry?: (sample: MatchTelemetrySample) => void) =>
      local ? run(null, async () => {}) : (assertPrepared(r), mountOnlineMatch({ room: r, id, trainer: o.trainer,
        read: () => online.backend.readMatch(r.code), watchStatus: listener => online.backend.watchMatch(r.code, r.startsAt!, listener, r.players.map(p => p.id), onTelemetry), onServerTime: (server, sent, received) => online.backend.observeServerTime(r.code, server, sent, received), notify: text => { msg.textContent = text; }, onAbort: () => { body.replaceChildren(); }, allowCountdown }, run));
    const mode = node('p','');
    page.append(node('h2', 'MULTIPLAYER · ' + o.game.toUpperCase()), mode, compatibility, msg, body, button('← TERUG', o.back));
    const render = () => {
      if (closed || matchStop) return; body.replaceChildren();
      mode.textContent = roles ? (local ? 'LOKALE KLUISLOBBY' : 'ONLINE KLUISLOBBY') + (o.game==='vault-coop'?' · CO-OP':' · 1V1') : local ? 'LOKALE TESTLOBBY · twee tabbladen' : o.game === 'sprint8' ? 'ONLINE · SPRINT 8' : 'ONLINE · VLUCHTEN 1V1';
      if (!room) {
        const input = document.createElement('input'); input.placeholder = 'KAMERCODE'; input.maxLength = 6; input.value = o.invite ?? ''; input.setAttribute('aria-label','Kamercode');
        if (roles) { const select = document.createElement('select'); select.setAttribute('aria-label','Eigen rol bij aanmaken'); for (const role of roles) { const option = document.createElement('option'); option.value = role; option.textContent = roleLabel(role); select.append(option); } select.value = hostRole ?? roles[0]; select.onchange = () => { hostRole = roles.find(r => r === select.value); }; body.append(node('p','Kies je rol bij aanmaken'),select); }
        if (o.game !== 'sprint8') body.append(button(local ? 'NAAR ONLINE WEDSTRIJD' : roles?'NAAR LOKALE WEDSTRIJD':'NAAR LOKALE WEDSTRIJD', () => { if (!busy) { local = !local; render(); } })); body.append(button('WEDSTRIJD AANMAKEN', () => { const bytes = crypto.getRandomValues(new Uint8Array(6)); if (busy) return; code = Array.from(bytes, b => 'ACDEFGHJKMNPQRSTUVWXYZ2345679'[b % 'ACDEFGHJKMNPQRSTUVWXYZ2345679'.length]).join(''); void enter('create'); }), input, button('DEELNEMEN', () => { if (busy) return; code = input.value.trim().toUpperCase(); void enter('join'); })); return;
      }
      const r = room; const me = r.players.find(p => p.id === id); if (!me) return;
      body.append(node('h3', 'KAMER ' + r.code), button('UITNODIGING KOPIEREN', () => { const url = new URL(location.href); url.searchParams.delete('adapter'); url.searchParams.set('room', r.code); url.searchParams.set('game', o.game); if (local) url.searchParams.set('local','1'); else url.searchParams.delete('local'); void navigator.clipboard.writeText(url.href).then(() => { msg.textContent = 'Link gekopieerd.'; }, () => { msg.textContent = url.href; }); }));
      for (const p of r.players) { const line=node('p', `${p.name}${roles ? ' · '+roleLabel(roleFor(r,p.id)) : ''} · FTP ${p.ftp} W · ${p.trainer === 'real' ? 'Trainer' : p.trainer === 'simulator' ? 'Simulator' : 'Niet verbonden'} · ${p.ready ? 'GEREED' : 'WACHT'}${p.id === r.host ? ' · HOST' : ''}`); line.prepend(riderBadge(p.rider)); body.append(line); }
      if (!local && riderId(me.rider) !== riderId(o.rider)) body.append(node('p', 'Let op: serverprofiel gebruikt ' + riderId(me.rider) + ' in plaats van jouw keuze ' + riderId(o.rider) + '.'));
      if (r.startsAt !== null && o.game === 'sprint8') { return; }
      if (r.host === id) {
        body.append(button(r.settings.simulator ? 'SIMULATOR TOEGESTAAN' : 'SIMULATOR NIET TOEGESTAAN', () => void send({type:'settings',settings:{...r.settings,simulator:!r.settings.simulator}})));
        if (o.game === 'vluchten') { body.append(button(r.settings.chaseRole==='police'?'HOST: POLITIE':'HOST: VLUCHTER',()=>void send({type:'settings',settings:{...r.settings,chaseRole:r.settings.chaseRole==='police'?'fugitive':'police'}})),button(r.settings.arcade?'ARCADE':'CLASSIC',()=>void send({type:'settings',settings:{...r.settings,arcade:!r.settings.arcade}}))); }
        if (o.game === 'vluchten') for (const duration of [5,10,15,20]) { const b = button(`${duration} MIN${duration === r.settings.duration ? ' ✓' : ''}`, () => void send({type:'settings',settings:{...r.settings,duration}})); body.append(b); }
      }
      body.append(button('TRAINER VERBINDEN', () => { void o.connect().then(() => send({type:'trainer',trainer:o.trainer()})).catch(e => { msg.textContent = String(e); }); }), button(me.ready ? 'NIET GEREED' : 'GEREED', () => void send({type:'ready',ready:!me.ready})));
      if (r.host === id) { const start = button((!local && o.game === 'sprint8' || roles || o.game==='vluchten') ? 'START WEDSTRIJD' : 'TEST COUNTDOWN (GEEN SPEL)', () => void send({type:'start'})); start.disabled = r.players.length !== 2 || !r.players.every(p => p.ready) || (r.startsAt !== null && (!local && o.game === 'sprint8' || r.startsAt > gameNow())); body.append(start); }
      if (r.startsAt !== null) { const countdown = node('h3', Math.max(0, Math.ceil((r.startsAt-gameNow())/1000)).toString()); countdown.dataset.countdown = String(r.startsAt); body.append(countdown); }
    };
    send = async cmd => { if (busy || closed) return; busy = true; try { let outgoing = cmd;
      let candidate: (PreparedMatch & {selection: string}) | undefined;
      if (!local && (cmd.type === 'create' || cmd.type === 'join' || cmd.type === 'start' || (cmd.type === 'ready' && cmd.ready))) {
        if (matchStop) return;
        const preparing = cmd.type === 'start' || cmd.type === 'ready';
        const snapshot = preparing ? room : null;
        if (preparing && (!snapshot || snapshot.players.length < 2)) throw Error('Wacht op de andere speler voordat je je gereed meldt.');
        compatibility.textContent = 'GTBVI-versie en spelbestanden controleren…';
        const check = await checkMultiplayerDownloads({game:o.game, ...(snapshot ? {room:snapshot} : {}), ...(o.rider !== undefined ? {appearance:o.rider} : {}), signal:downloadAbort.signal, notify:text => { if (!closed) compatibility.textContent=text; }});
        if (closed || matchStop) return;
        if (snapshot) {
          if (room !== snapshot || !check.selection) throw Error('De kamer is gewijzigd. Probeer opnieuw.');
          const peers = peerIds(snapshot.players);
          candidate = {code:snapshot.code, build:check.build, peers, selection:check.selection};
          if (cmd.type === 'start' && (!preparedFor(prepared, snapshot) || prepared?.build !== candidate.build || prepared?.selection !== candidate.selection)) throw Error('Niet alle spelers zijn gereed met dezelfde GTBVI-build. Laat iedereen zich opnieuw gereed melden.');
          outgoing = Object.assign({}, cmd, {clientBuild:check.build, clientPeers:peers});
        }
        compatibility.textContent = 'GTBVI-build ' + check.build.slice(0,8) + ' · ' + (snapshot ? 'spelbestanden gereed' : 'versie gecontroleerd');
      }
      if (closed) return;
      const reply = await backend.request(code,outgoing);
      if (!closed && candidate) {
        if (reply.room?.players.find(p=>p.id===id)?.clientBuild !== candidate.build) throw Error('De server heeft de MP-05-buildcontrole niet bevestigd. Controleer de SQL-installatie en meld je opnieuw gereed.');
        prepared = candidate;
      } else if (cmd.type === 'ready' && !cmd.ready || cmd.type === 'leave' || cmd.type === 'trainer' || cmd.type === 'settings') prepared = undefined; if (closed && (cmd.type === 'create' || cmd.type === 'join')) { void backend.request(code,{type:'leave'}).catch(() => {}); } if (!closed) { offset = reply.now - Date.now(); room = reply.room; msg.textContent = ''; render(); } } catch(e) { if (!closed) { msg.textContent = String(e); if (!local && (cmd.type === 'create' || cmd.type === 'join' || cmd.type === 'start' || (cmd.type === 'ready' && cmd.ready))) compatibility.textContent = String(e); } } finally { busy = false; } };
    const enter = async (type: 'create' | 'join') => { if (busy) return; if(o.game==='vluchten'){o.audio?.init();o.audio?.setPaused(false);} busy = true; try { if (!local) { if (!onlineConfigured()) throw Error('Online lobby niet geconfigureerd. Kies lokale testlobby of configureer Supabase.'); id = await online.identify(); backend = online.backend; } else { id = crypto.randomUUID(); backend = new LocalLobby(id,o.game); } } catch(e) { msg.textContent = String(e); return; } finally { busy = false; } if (closed) return; await send({type,name:o.name,ftp:o.ftp,rider:riderId(o.rider),...(type === 'create' && hostRole ? {hostRole} : {})}); if (closed || !room) return; off?.(); off = backend.watch(code, reply => { if (!busy && !closed && matchStop && o.game==='vluchten' && reply.room?.startsAt==null) { matchStop(); matchStop=undefined; } if (!busy && !closed && !matchStop) { offset = reply.now - Date.now(); room = reply.room; msg.textContent = ''; render(); } }); await send({type:'trainer',trainer:o.trainer()}); };
    timer = setInterval(() => {
      if (matchStop) return;
      if(o.game==='vluchten' && room?.startsAt!=null && gameNow()>=room.startsAt && !busy){
        const r=room; mode.textContent='VLUCHTEN · 1V1';
        try { matchStop=mountProtected(r, safety=>mountChase(body,r,id,local?localChase(id,r.host):safety!.wrap(online.chase),o.sample,safety?safety.attachLease(o.lease?.('sim')??null):o.lease?.('sim')??null,gameNow,o.trainer()==='simulator'?o.simulator:undefined,()=>{matchStop?.();matchStop=undefined;void send({type:'settings',settings:{...r.settings,chaseRole:r.settings.chaseRole==='police'?'fugitive':'police'}});},o.audio)); }catch(e){msg.textContent=String(e);matchStop=()=>{};}return;
      }
      if(roles && room?.startsAt!=null && gameNow()>=room.startsAt && !busy){
        off?.(); if(timer!==undefined)clearInterval(timer); mode.textContent=o.game==='vault-coop'?'OPEN DE KLUIS · CO-OP':'OPEN DE KLUIS · 1V1';
        try{const r=room; matchStop=mountProtected(r,safety=>mountCoop(body,r,id,local?localCoop(id,r.host):safety!.wrap(online.coop),o.sample,safety?safety.attachLease(o.lease?.(roleFor(r,id)==='cadence'?'erg':'sim')??null):o.lease?.(roleFor(r,id)==='cadence'?'erg':'sim')??null,o.trainer()==='simulator'?o.simulator:undefined,o.back,o.audio));}catch(e){msg.textContent=String(e);matchStop=()=>{};}return;
      }
      if (!local && o.game === 'sprint8' && room?.startsAt != null) {
        if (busy) return;
        if (room.players.length !== 2 || !room.players.some(p => p.id === id)) { msg.textContent = 'Wedstrijdkamer niet meer geldig. Ga terug en open een nieuwe kamer.'; return; }
        off?.();
        if (timer !== undefined) clearInterval(timer);
        mode.textContent = 'ONLINE · SPRINT 8 WEDSTRIJD'; page.classList.add('game'); page.dataset.spel = 'sprint8';
        msg.textContent = '';
        try { const r=room; const telemetry = new PresentationTelemetry(r.startsAt!, id, r.players.map(p => p.id)); matchStop = mountProtected(r, (safety, confirm)=>mountMultiplayerSprint(body, r, id, safety!.wrap(online.exchange, reply=>sprintMatchFinished(reply,r.startsAt!,id,r.players.find(p=>p.id!==id)!.id), confirm), o.sample, gameNow, () => { msg.textContent = 'Wedstrijd beëindigd. Kies TERUG om de kamer te verlaten.'; }, o.trainer() === 'simulator' ? o.simulator : undefined, riderId(o.rider), o.trainer, telemetry), true, sample => telemetry.accept(sample, performance.now())); } catch (e) { msg.textContent = 'Wedstrijd starten mislukt: ' + String(e); matchStop = () => {}; }
        return;
      }
      const c = body.querySelector<HTMLElement>('[data-countdown]'); if (c) { const left = Math.ceil((Number(c.dataset.countdown)-gameNow())/1000); c.textContent = left > 0 ? String(left) : (!local && o.game === 'sprint8' ? 'Wedstrijd wordt geopend…' : 'Countdown-test voltooid (geen wedstrijd)'); } const me = room?.players.find(p => p.id === id); if (me && room?.startsAt == null && me.trainer !== o.trainer()) void send({type:'trainer',trainer:o.trainer()}); }, 250);
    render(); return page;
  }, onLeave() { closed = true; downloadAbort.abort(); prepared = undefined; matchStop?.(); off?.(); if (timer !== undefined) clearInterval(timer); if (room) void backend.request(code,{type:'leave'}).catch(() => {}); } };
}
