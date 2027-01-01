// MP-04c: match-scoped invalidation messages, never telemetry or trainer commands.
const codePattern = /^[A-Z0-9]{6}$/;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const MATCH_HINT_EVENT = 'match_changed';
export const MATCH_STATUS_POLL_MS = 8000;
export function matchTopic(code: string, start: number, user: string): string {
  if (!codePattern.test(code) || !Number.isSafeInteger(start) || start <= 0 || !uuidPattern.test(user)) throw Error('Invalid match channel');
  return `realtime:gtbvi:match:v1:${code}:${start}:${user}`;
}
// Global sequence is transmitted as a decimal string to preserve bigint precision.
// A gap is harmless: every accepted hint asks for the latest authoritative state.
export class MatchHintOrder {
  private last = 0n;
  constructor(private readonly start: number) {}
  accept(payload: unknown): boolean {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return false;
    const p = payload as Record<string, unknown>;
    if (p.v !== 1 || p.start !== this.start || typeof p.revision !== 'string' || !/^[1-9][0-9]{0,18}$/.test(p.revision)) return false;
    const revision = BigInt(p.revision);
    if (revision > 9223372036854775807n || revision <= this.last) return false;
    this.last = revision;
    return true;
  }
}
