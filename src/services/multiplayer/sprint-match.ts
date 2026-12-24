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
