import type { MatchTelemetrySample } from './match-telemetry';
import type { MatchPlayer } from './sprint-match';

// A match-local, presentation-only cache. The existing validated RPC data
// remains authoritative; this class does not update the RPC player objects.
export const PRESENTATION_MAX_AGE_MS = 2000;
export const PRESENTATION_FUTURE_TOLERANCE_MS = 500;

type Entry = { sample: MatchTelemetrySample; receivedAt: number };

export class PresentationTelemetry {
  private readonly peers: Set<string>;
  private readonly latest = new Map<string, Entry>();

  constructor(private readonly start: number, self: string, members: readonly string[]) {
    this.peers = new Set(members.filter(id => id !== self));
  }

  // Called only for samples accepted by MatchTelemetryOrder on the existing
  // private match channel. Reconnects do not reset this cache.
  accept(sample: MatchTelemetrySample, receivedAt: number): void {
    if (!this.peers.has(sample.sender) || !Number.isSafeInteger(sample.at) ||
        sample.at < this.start || !Number.isFinite(receivedAt)) return;
    const previous = this.latest.get(sample.sender);
    if (previous && sample.at <= previous.sample.at) return;
    this.latest.set(sample.sender, { sample: { ...sample }, receivedAt });
  }

  select(rpc: MatchPlayer | undefined, serverNow: number, localNow: number): MatchPlayer | MatchTelemetrySample | undefined {
    // Do not display telemetry before the first official sample for this peer.
    if (!rpc || !this.peers.has(rpc.id) || !Number.isFinite(serverNow) ||
        !Number.isFinite(localNow) || !Number.isSafeInteger(rpc.at) || serverNow < this.start) return rpc;
    const entry = this.latest.get(rpc.id);
    if (!entry || entry.sample.at <= rpc.at) return rpc;
    const serverAge = serverNow - entry.sample.at;
    const localAge = localNow - entry.receivedAt;
    if (serverAge < -PRESENTATION_FUTURE_TOLERANCE_MS || serverAge >= PRESENTATION_MAX_AGE_MS ||
        localAge < 0 || localAge >= PRESENTATION_MAX_AGE_MS) return rpc;
    return entry.sample;
  }
}
