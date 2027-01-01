import type { ControlLeaseHandle } from '../../types/game';
import { MatchRejectedError } from './match-rejection'; // MP-04e1

// Local policy only: server messages can never acquire or re-arm a trainer lease.
export const MATCH_REPLY_LIMIT_MS = 3000;
export const MATCH_PEER_LIMIT_MS = 5000;
export const MATCH_CHECK_INTERVAL_MS = 100;
export type MatchSafetyState = 'active' | 'finished' | 'tripped' | 'disposed';
export type MatchSafetyReason = 'network' | 'peer' | 'trainer' | 'hidden' | 'match';

export interface MatchSafetyOptions {
  code: string;
  start: number;
  playerId: string;
  playerIds: readonly string[];
  // Countdown time remaining, obtained from a fresh server read.
  startDelayMs: number;
  now: () => number;
  trainerReady: () => boolean;
  hidden: () => boolean;
  onTrip: (reason: MatchSafetyReason) => void;
  // MP-04a: observe time only after the existing freshness checks.
  onServerTime?: (server: number, sent: number, received: number) => void;
}

type Reply = { now: number; players: unknown };
type Exchange<Args extends unknown[], R extends Reply> = (code: string, start: number, ...args: Args) => Promise<R>;

function sampleTime(players: unknown, id: string): number | undefined {
  const entry: unknown = Array.isArray(players)
    ? players.find((p: unknown) => !!p && typeof p === 'object' && 'id' in p && p.id === id)
    : players && typeof players === 'object' && Object.prototype.hasOwnProperty.call(players, id)
      ? (players as Record<string, unknown>)[id] : undefined;
  return entry && typeof entry === 'object' && 'at' in entry && typeof entry.at === 'number' && Number.isFinite(entry.at)
    ? entry.at : undefined;
}

export class MatchSafety {
  private status: MatchSafetyState = 'active';
  private lastLocal: number;
  private lastPeer: number;
  private lastServer: number | undefined;
  private lease: ControlLeaseHandle | undefined;
  private pending = false;
  private terminalSent = false;
  private readonly peers: readonly string[];

  constructor(private readonly o: MatchSafetyOptions) {
    if (!Number.isSafeInteger(o.start) || o.start <= 0 || !Number.isFinite(o.startDelayMs) ||
        !o.playerId || !o.playerIds.includes(o.playerId) || new Set(o.playerIds).size !== o.playerIds.length) {
      throw Error('Ongeldige wedstrijdidentiteit.');
    }
    this.peers = o.playerIds.filter(id => id !== o.playerId);
    this.lastLocal = this.lastPeer = o.now() + Math.max(0, o.startDelayMs);
  }
  get state(): MatchSafetyState { return this.status; }

  /** A verified room rejection is terminal for this instance, including cleanup RPCs. */
  rejectServerMatch(): void {
    this.terminalSent = true;
    this.trip('match');
  }

  private release(): void {
    const lease = this.lease;
    this.lease = undefined;
    if (lease?.active) lease.release();
  }
  private trip(reason: MatchSafetyReason): false {
    if (this.status === 'active') {
      this.status = 'tripped';
      try { this.release(); } finally { this.o.onTrip(reason); }
    }
    return false;
  }
  check(): boolean {
    if (this.status !== 'active') return false;
    if (this.o.hidden()) return this.trip('hidden');
    if (!this.o.trainerReady() || (this.lease && !this.lease.active)) return this.trip('trainer');
    const now = this.o.now();
    if (now - this.lastLocal >= MATCH_REPLY_LIMIT_MS) return this.trip('network');
    if (this.peers.length && now - this.lastPeer >= MATCH_PEER_LIMIT_MS) return this.trip('peer');
    return true;
  }
  /** The caller already acquired this lease locally. Never replaces it. */
  attachLease(lease: ControlLeaseHandle | null): ControlLeaseHandle | null {
    if (!lease) { this.trip('trainer'); return null; }
    if (this.lease || !this.check()) {
      if (lease.active) lease.release();
      throw Error('Trainerbesturing niet beschikbaar.');
    }
    this.lease = lease;
    const owner = this;
    return {
      get active() { return owner.status === 'active' && lease.active; },
      touch() { if (owner.check()) lease.touch(); },
      setTargetPower(watts) { if (owner.check()) lease.setTargetPower(watts); },
      setSimulation(grade) { if (owner.check()) lease.setSimulation(grade); },
      release() { owner.finish(); },
    };
  }
  finish(): void {
    if (this.status !== 'active') return;
    this.status = 'finished';
    this.release();
  }
  dispose(): void {
    if (this.status === 'disposed') return;
    if (this.status !== 'tripped') this.status = 'disposed';
    this.release();
  }
  /** A validated fresh reply from the same exchange, not a successful lobby ping. */
  private acknowledge(reply: Reply, requested: number): void {
    if (!reply || !Number.isSafeInteger(reply.now) || reply.now < this.o.start ||
        (this.lastServer !== undefined && reply.now <= this.lastServer)) throw Error('Verouderd wedstrijdantwoord.');
    const fresh = (id: string) => {
      const at = sampleTime(reply.players, id);
      return at !== undefined && at <= reply.now && reply.now - at < MATCH_REPLY_LIMIT_MS;
    };
    if (!fresh(this.o.playerId)) throw Error('Geen actuele eigen wedstrijdmeting.');
    this.lastServer = reply.now;
    const received = this.o.now();
    // The full round trip is a conservative upper bound on delivery age.
    const deliveryAge = Math.max(0, received - requested);
    this.lastLocal = received - deliveryAge - (reply.now - sampleTime(reply.players, this.o.playerId)!);
    if (this.peers.length && this.peers.every(fresh)) {
      const oldest = Math.min(...this.peers.map(id => sampleTime(reply.players, id)!));
      this.lastPeer = received - deliveryAge - (reply.now - oldest);
    }
    if (this.check()) this.o.onServerTime?.(reply.now, requested, received);
  }

  /** Generic adapter: current v1 RPCs validate room membership and start timestamp.
   * Never retries an earlier command. Stops accepting late responses after a trip.
   * A cleanup stop is best-effort and carries no new active trainer command.
   */
  wrap<Args extends unknown[], R extends Reply>(exchange: Exchange<Args, R>,
    finished?: (reply: R) => boolean, beforeFirst?: () => Promise<void>): Exchange<Args, R> {
    let verified = !beforeFirst;
    return async (code, start, ...args) => {
      if (code !== this.o.code || start !== this.o.start) {
        this.trip('match'); throw Error('Wedstrijdreferentie gewijzigd.');
      }
      const input = args[0];
      const stopping = !!input && typeof input === 'object' && 'stop' in input && input.stop === true;
      if (stopping && this.status !== 'active') {
        // Explicit stop can finish the existing game protocol. Teardown can send
        // at most one final stop; never overlap a pending active sample.
        if (this.terminalSent || this.pending) throw Error('Wedstrijd beëindigd.');
        if (this.status !== 'finished') this.terminalSent = true;
        this.pending = true;
        try { return await exchange(code, start, ...args); }
        catch (error) {
          if (error instanceof MatchRejectedError) this.rejectServerMatch();
          throw error;
        }
        finally { this.pending = false; }
      }
      if (!this.check() || this.pending) throw Error('Wedstrijdverbinding niet beschikbaar.');
      this.pending = true;
      try {
        if (!verified && beforeFirst) {
          await beforeFirst();
          if (!this.check()) throw Error('Wedstrijd beëindigd.');
          verified = true;
        }
        const requested = this.o.now();
        const reply = await exchange(code, start, ...args);
        if (!this.check()) throw Error('Wedstrijd beëindigd.');
        this.acknowledge(reply, requested);
        if (!this.check()) throw Error('Wedstrijd beëindigd.');
        if (finished?.(reply)) this.finish();
        return reply;
      } catch (error) {
        if (error instanceof MatchRejectedError) this.rejectServerMatch();
        throw error;
      } finally { this.pending = false; }
    };
  }
}
