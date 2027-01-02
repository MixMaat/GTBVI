import type { CoopReply } from './vault-coop';

// A server reply may contain host-authored JSON. Check the shape before the UI
// derives a local ERG setpoint from the difficulty. Never coerce invalid input.
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const number = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const integer = (v: unknown): v is number => number(v) && Number.isSafeInteger(v);
const nullableNumber = (v: unknown): boolean => v === null || number(v);
const difficulty = (v: unknown): boolean => integer(v) && v >= 0 && v <= 3;
const phases = ['intro','warmup','countdown','vault','closing','exit','recovery','transition','finished'];

export function validateVaultReply(value: unknown): CoopReply {
  const invalid = () => Error('Ongeldig online kluisantwoord.');
  if (!object(value) || !integer(value.now) || value.now <= 0 || !object(value.players)) throw invalid();
  for (const player of Object.values(value.players)) {
    if (!object(player) || !integer(player.at) || player.at <= 0 ||
        !nullableNumber(player.power) || !nullableNumber(player.cadence) ||
        !(player.choice === null || difficulty(player.choice)) || typeof player.stop !== 'boolean') throw invalid();
  }
  const state = value.state;
  if (state !== null) {
    if (!object(state) || !difficulty(state.difficulty) || typeof state.phase !== 'string' || !phases.includes(state.phase) ||
        typeof state.paused !== 'boolean' || !nullableNumber(state.target) ||
        !['remaining','round','opening','alarms','money','step','steps','progress'].every(k => number(state[k])) ||
        (state.versusOutcome !== undefined && state.versusOutcome !== null && state.versusOutcome !== 'completed' && state.versusOutcome !== 'aborted') ||
        (state.scores !== undefined && (!Array.isArray(state.scores) || state.scores.length !== 2 || !state.scores.every(number)))) throw invalid();
  }
  return value as unknown as CoopReply;
}

