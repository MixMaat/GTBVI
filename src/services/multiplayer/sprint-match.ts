import { prijzen } from '../../games/sprint8/geld';

// Multiplayer-only schedule; no single-player state or persistence.
export const MATCH_SECONDS = 1170;
export function phaseAt(seconds: number) {
  const t = Math.max(0, seconds);
  if (t < 140) return { label: 'Warming-up', round: 0, remaining: 150-t };
  if (t < 150) return { label: 'Voorbereiden', round: 1, remaining: 150-t };
  if (t >= 1170) return { label: 'Afgelopen', round: 0, remaining: 0 };
  if (t >= 1020) return { label: 'Cooling-down', round: 0, remaining: 1170-t };
  const round = Math.floor((t-150)/120)+1, within = (t-150)%120;
  return { label: within < 30 ? 'Sprint' : within >= 110 ? 'Voorbereiden' : 'Herstel', round: within >= 110 ? round+1 : round, remaining: within < 30 ? 30-within : 120-within };
}
export interface MatchSample { power: number; cadence: number | null; speed: number | null }
export interface MatchPlayer extends MatchSample { id: string; at: number; distances: number[] }
export interface MatchReply { now: number; players: MatchPlayer[] }
export type MatchExchange = (code: string, start: number, sample: MatchSample) => Promise<MatchReply>;

// MP-09: use the existing server schedule and prize model. A round is settled
// only after both authenticated sample rows have crossed its finish boundary.

const inRange = (v: unknown, max: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max;
export function validSprintSample(value: unknown): value is MatchSample {
  if (!value || typeof value !== 'object') return false;
  const s = value as Partial<MatchSample>;
  return inRange(s.power, 3000) && (s.cadence === null || inRange(s.cadence, 250)) &&
    (s.speed === null || inRange(s.speed, 150));
}

export function validateSprintReply(value: unknown, start: number): MatchReply {
  const r = value as Partial<MatchReply> | null;
  if (!r || !Number.isSafeInteger(r.now) || r.now! < start || !Array.isArray(r.players) || r.players.length > 2 ||
      !r.players.every(p => p && typeof p.id === 'string' && p.id.length > 0 &&
        Number.isSafeInteger(p.at) && p.at >= start && p.at <= r.now! && validSprintSample(p) &&
        Array.isArray(p.distances) && p.distances.length === 8 && p.distances.every((d: unknown) => inRange(d, 1_000_000))) ||
      new Set(r.players.map(p => p.id)).size !== r.players.length) throw Error('Ongeldig Sprint 8-wedstrijdantwoord.');
  return r as MatchReply;
}

export const sprintEndMs = (start: number, round: number) => start + (180 + (round - 1) * 120) * 1000;
export type SprintRoundResult = { round: number; result: ReturnType<typeof prijzen> };

export function settledSprintRounds(reply: MatchReply, start: number, id: string, rivalId: string): SprintRoundResult[] {
  validateSprintReply(reply, start);
  if (id === rivalId || reply.players.some(p => p.id !== id && p.id !== rivalId)) throw Error('Ongeldige Sprint 8-deelnemers.');
  const own = reply.players.find(p => p.id === id), rival = reply.players.find(p => p.id === rivalId);
  if (!own || !rival) return [];
  const rounds: SprintRoundResult[] = [];
  for (let round = 1; round <= 8; round++) {
    const end = sprintEndMs(start, round);
    if (reply.now < end || own.at < end || rival.at < end) break;
    rounds.push({ round, result: prijzen(round, own.distances[round - 1]!, rival.distances[round - 1]!) });
  }
  return rounds;
}

export function sprintMatchFinished(reply: MatchReply, start: number, id: string, rivalId: string): boolean {
  return settledSprintRounds(reply, start, id, rivalId).length === 8 && reply.now >= start + MATCH_SECONDS * 1000;
}
