import type { Reply, Room } from '../services/multiplayer/lobby';
import { MatchSafety, MATCH_CHECK_INTERVAL_MS, type MatchSafetyReason } from '../services/multiplayer/match-safety';

// Compare immutable v1 match identity and the role/FTP/trainer settings used by
// the existing adapters. No game-specific list here.
export function sameOnlineMatch(expected: Room, reply: Reply, id: string): boolean {
  const r = reply.room;
  if (!r || reply.error || !Number.isSafeInteger(reply.now) || expected.startsAt === null ||
      r.startsAt !== expected.startsAt || r.code !== expected.code || r.host !== expected.host ||
      r.players.length !== expected.players.length || !r.players.some(p => p.id === id)) return false;
  const keys = Object.keys(expected.settings).sort();
  if (keys.join(',') !== Object.keys(r.settings).sort().join(',')) return false;
  const a = expected.settings as unknown as Record<string, unknown>;
  const b = r.settings as unknown as Record<string, unknown>;
  return keys.every(k => a[k] === b[k]) && expected.players.every(p => {
    const q = r.players.find(x => x.id === p.id);
    return !!q && q.ready && q.ftp === p.ftp && q.trainer === p.trainer && q.trainer !== 'none';
  });
}

interface Options {
  room: Room;
  id: string;
  trainer: () => string;
  read: () => Promise<Reply>;
  // MP-04c: authoritative reads triggered by match hints or fallback polling.
  watchStatus?: (listener: (reply: Reply) => void) => () => void;
  allowCountdown?: boolean;
  notify: (message: string) => void;
  onAbort?: () => void;
  // MP-04a: same monotonic clock source as the existing safety checks.
  onServerTime?: (server: number, sent: number, received: number) => void;
  environment?: { document: EventTarget & { readonly hidden: boolean }; window: EventTarget };
}
const reasons: Record<MatchSafetyReason, string> = {
  network: 'Wedstrijdverbinding verloren.', peer: 'Geen actuele gegevens van medespeler(s).',
  trainer: 'Trainerbesturing niet meer beschikbaar.', hidden: 'App naar achtergrond.', match: 'Wedstrijd gewijzigd.',
};

/** Async verification before mounting, with synchronous teardown for the router.
 * After a safety trip, the old match is terminal; no remount and no lease re-arm.
 */
export function mountOnlineMatch(o: Options, mount: (safety: MatchSafety, confirm: () => Promise<void>) => () => void): () => void {
  const doc = o.environment?.document ?? document;
  const win = o.environment?.window ?? window;
  let closed = false;
  let cleanup: (() => void) | undefined;
  let monitor: ReturnType<typeof setInterval> | undefined;
  let safety: MatchSafety | undefined;
  let offStatus: (() => void) | undefined;
  const expectedTrainer = o.room.players.find(p => p.id === o.id)?.trainer;
  const ready = () => !!expectedTrainer && expectedTrainer !== 'none' && o.trainer() === expectedTrainer;
  const clearMonitor = () => {
    if (monitor !== undefined) clearInterval(monitor);
    monitor = undefined;
    const off = offStatus; offStatus = undefined; off?.();
    doc.removeEventListener('visibilitychange', check);
    win.removeEventListener('pagehide', pageHide);
  };
  function check() {
    if (!safety) { if (doc.hidden || !ready()) fail('Trainer of wedstrijd niet beschikbaar.'); return; }
    if (!safety.check()) clearMonitor();
  }
  function pageHide() { fail('App verlaten.'); }
  function stop() {
    if (closed) return;
    closed = true;
    clearMonitor();
    try { safety?.dispose(); } finally { const fn = cleanup; cleanup = undefined; fn?.(); }
  }
  function fail(message: string) {
    if (closed) return;
    try { stop(); } finally { o.onAbort?.(); o.notify(message + ' Trainerbesturing wordt niet automatisch hervat. Kies TERUG voor een nieuwe wedstrijd.'); }
  }
  const verify = async (countdownAllowed = false) => {
    if (closed || doc.hidden || !ready()) throw Error('Trainer of wedstrijd niet beschikbaar.');
    const sentAt = performance.now();
    const reply = await o.read();
    const readMs = performance.now() - sentAt;
    if (closed || doc.hidden || !ready() || !sameOnlineMatch(o.room, reply, o.id)) throw Error('Wedstrijdkamer niet meer geldig.');
    // Reject a very delayed read; server time may precede delivery.
    if (readMs >= 2000) throw Error('Wedstrijdcontrole duurde te lang.');
    // Do not open a stale countdown far into a running match.
    if (!countdownAllowed && reply.now < o.room.startsAt!) throw Error('De gezamenlijke start is nog niet bereikt.');
    if (reply.now + readMs - o.room.startsAt! >= 3000) throw Error('De gezamenlijke start is gemist.');
    return reply;
  };
  void (async () => {
    try {
      o.notify('Wedstrijdverbinding controleren…');
      doc.addEventListener('visibilitychange', check);
      win.addEventListener('pagehide', pageHide);
      monitor = setInterval(check, MATCH_CHECK_INTERVAL_MS);
      const reply = await verify(o.allowCountdown === true);
      if (closed) return;
      safety = new MatchSafety({ code: o.room.code, start: o.room.startsAt!, playerId: o.id,
        playerIds: o.room.players.map(p => p.id), startDelayMs: o.room.startsAt! - reply.now,
        now: () => performance.now(), trainerReady: ready, hidden: () => doc.hidden,
        onTrip: reason => fail(reasons[reason]),
        ...(o.onServerTime ? { onServerTime: o.onServerTime } : {}),
      });
      if (!safety.check()) return;
      o.notify('');
      // Sprint mounts during its countdown; verify again at its first sample.
      const fn = mount(safety, async () => { await verify(); });
      if (closed) fn(); else {
        cleanup = fn;
        if (safety.state === 'active' && o.watchStatus) {
          const off = o.watchStatus(status => {
            if (closed || safety?.state !== 'active') return;
            if (!sameOnlineMatch(o.room, status, o.id)) fail('Wedstrijdkamer is door de server gewijzigd.');
          });
          if (closed || safety.state !== 'active') off(); else offStatus = off;
        }
      }
    } catch (e) { if (!closed) fail(String(e)); }
  })();
  return stop;
}
