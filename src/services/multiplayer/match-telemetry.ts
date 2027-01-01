// MP-04d: receive-only presentation/diagnostic data, never a game or safety input.
export const MATCH_TELEMETRY_EVENT = 'match_telemetry';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export interface MatchTelemetrySample {
  readonly sender: string;
  readonly at: number;
  readonly power: number | null;
  readonly cadence: number | null;
  readonly speed: number | null;
}
function metric(value: unknown, maximum: number): value is number | null {
  return value === null || (typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= maximum);
}
export interface TelemetryStats { accepted: number; rejected: number; maxSampleGapMs: number; }
// Order by server sample time per player, not by a global sequence. A missing
// frame is harmless; a reconnect does not reset the last accepted sample.
export class MatchTelemetryOrder {
  private readonly members: Set<string>;
  private readonly last = new Map<string, number>();
  private accepted = 0;
  private rejected = 0;
  private maxSampleGapMs = 0;
  constructor(private readonly start: number, members: readonly string[]) {
    this.members = new Set(members.filter(id => uuid.test(id)));
  }
  snapshot(): TelemetryStats { return { accepted: this.accepted, rejected: this.rejected, maxSampleGapMs: this.maxSampleGapMs }; }
  accept(payload: unknown, self: string): MatchTelemetrySample | null {
    const reject = () => { this.rejected++; return null; };
    if (!payload || typeof payload !== 'object' || Array.isArray(payload) || !this.members.has(self)) return reject();
    const p = payload as Record<string, unknown>;
    if (p.v !== 1 || p.start !== this.start || typeof p.sender !== 'string' || p.sender === self || !this.members.has(p.sender) ||
        typeof p.at !== 'number' || !Number.isSafeInteger(p.at) || p.at < this.start ||
        !metric(p.power, 3000) || !metric(p.cadence, 250) || !metric(p.speed, 150)) return reject();
    const previous = this.last.get(p.sender);
    if (previous !== undefined && p.at <= previous) return reject();
    if (previous !== undefined) this.maxSampleGapMs = Math.max(this.maxSampleGapMs, p.at - previous);
    this.last.set(p.sender, p.at);
    this.accepted++;
    return { sender: p.sender, at: p.at, power: p.power, cadence: p.cadence, speed: p.speed };
  }
}
// Diagnostics are opt-in, tab-local, never expose raw samples, identifiers or tokens.
export function telemetryDebugEnabled(): boolean {
  try { return typeof sessionStorage !== 'undefined' && sessionStorage.getItem('gtbvi.mp04d.debug') === '1'; }
  catch { return false; }
}
