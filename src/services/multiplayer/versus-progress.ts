import type { CoopReply, CoopState } from './vault-coop';
import type { VaultVersusModel } from '../../games/vault/versus-model';
import { COOP_SAMPLE_WINDOW_MS } from './coop-progress';

const measured = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;

/** Same gameplay freshness as co-op, but both roles require watts, not RPM. */
export function freshVersusPair(reply: CoopReply | null, firstId: string, secondId: string, ageMs: number): [number, number] | null {
  if (!reply || !Number.isSafeInteger(reply.now) || reply.now <= 0 ||
      firstId === secondId || !measured(ageMs)) return null;
  const a = reply.players[firstId], b = reply.players[secondId];
  if (!a || !b || a.stop || b.stop || !measured(a.power) || !measured(b.power)) return null;
  for (const p of [a,b]) {
    if (!Number.isSafeInteger(p.at) || p.at <= 0 || p.at > reply.now || reply.now-p.at+ageMs >= COOP_SAMPLE_WINDOW_MS) return null;
  }
  return [a.power,b.power];
}

/** No catch-up reward after a delayed loop, nor synthetic zero-watt sample. */
export function advanceVersusHost(model: Pick<VaultVersusModel,'phase'|'tick'|'advance'>, elapsed: number, pair: [number,number] | null): void {
  if (!Number.isFinite(elapsed) || elapsed <= 0 || model.phase === 'finished') return;
  if (!pair || elapsed > 1 || pair.some(p=>!measured(p))) model.advance(elapsed);
  else model.tick(elapsed,pair);
}

export type VersusResult =
  | { kind: 'completed'; scores: [number,number]; winner: 0|1|null }
  | { kind: 'aborted' }
  | { kind: 'unconfirmed' };

/** Host's terminal snapshot, not an independently calculated guest result. */
export function versusResult(state: CoopState): VersusResult {
  if (state.phase !== 'finished' || state.remaining !== 0) return {kind:'unconfirmed'};
  if (state.versusOutcome === 'aborted') return {kind:'aborted'};
  const scores = state.scores;
  if (state.versusOutcome !== 'completed' || state.round !== 2 || !scores ||
      !scores.every(s=>Number.isSafeInteger(s)&&s>=0) || scores[0]+scores[1]>18000) return {kind:'unconfirmed'};
  return {kind:'completed',scores,winner:scores[0]===scores[1]?null:scores[0]>scores[1]?0:1};
}
