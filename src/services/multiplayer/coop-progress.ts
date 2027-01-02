import { agreedChoice, type CoopReply } from './vault-coop';
import type { VaultCombinationModel } from '../../games/vault/combination-model';
import type { VaultDifficulty } from '../../games/vault/preview-model';

// Gameplay freshness, not a replacement for the shared match safety watchdog.
export const COOP_SAMPLE_WINDOW_MS = 2000;
export const COOP_STOP_CONFIRM_MS = 5000;
export type CoopPair = { watts: number; rpm: number; powerChoice: VaultDifficulty | null; cadenceChoice: VaultDifficulty | null };
const measured = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;

/** Age includes a conservative round-trip bound and time since receipt. Zero is a measurement. */
export function freshCoopPair(reply: CoopReply | null, powerId: string, cadenceId: string, ageMs: number): CoopPair | null {
  if (!reply || !Number.isSafeInteger(reply.now) || powerId === cadenceId || !measured(ageMs)) return null;
  const a = reply.players[powerId], b = reply.players[cadenceId];
  if (!a || !b || a.stop || b.stop || !measured(a.power) || !measured(b.cadence)) return null;
  for (const p of [a, b]) {
    if (!Number.isSafeInteger(p.at) || p.at > reply.now || reply.now - p.at + ageMs >= COOP_SAMPLE_WINDOW_MS) return null;
  }
  return { watts: a.power, rpm: b.cadence, powerChoice: a.choice, cadenceChoice: b.choice };
}

/** Only the host advances the existing model. Missing data consumes time, not rewards.
 * Do not backfill a delayed (>1 s) interval with a single sample. Singleplayer is untouched.
 */
export function advanceCoopHost(model: Pick<VaultCombinationModel, 'phase' | 'difficulty' | 'select' | 'tick' | 'advance'>, elapsed: number, pair: CoopPair | null): void {
  if (!Number.isFinite(elapsed) || elapsed <= 0 || model.phase === 'finished') return;
  if (!pair || elapsed > 1) {
    model.tick(elapsed, null, null); // existing missing-input path clears measurement windows
    model.advance(elapsed); // existing phase clock; no scoring or fabricated measurement
    return;
  }
  if (model.phase === 'recovery') model.select(agreedChoice(pair.powerChoice, pair.cadenceChoice, model.difficulty));
  model.tick(elapsed, pair.watts, pair.rpm);
}

/** Non-renewable local stop confirmation window, independent of incoming samples. */
export class CoopStopWindow {
  private at: number | null = null;
  request(now: number): boolean {
    if (this.at !== null) return false;
    this.at = now;
    return true;
  }
  expired(now: number): boolean { return this.at !== null && now - this.at >= COOP_STOP_CONFIRM_MS; }
}
