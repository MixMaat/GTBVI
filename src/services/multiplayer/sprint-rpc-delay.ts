// Conservative scheduling only; existing RPCs are still the authoritative source.
export const SPRINT_RPC_NORMAL_MS = 500;
export const SPRINT_RPC_QUIET_MS = 800;
const BOUNDARY_GUARD_MS = 5000;
const MATCH_DURATION_MS = 1170000;
const RPC_ROUNDTRIP_LIMIT_MS = 250;
const PEER_AGE_LIMIT_MS = 1500;

export interface SprintRpcTiming {
  elapsedMs: number;
  roundTripMs: number;
  ownAgeMs: number;
  peerAgeMs: number;
  localSamplePresent: boolean;
  realtimeFresh: boolean;
  resultsCurrent: boolean;
}

export function sprintRpcDelay(t: SprintRpcTiming): number {
  const { elapsedMs: elapsed, roundTripMs: rtt, ownAgeMs: own, peerAgeMs: peer } = t;
  if (![elapsed, rtt, own, peer].every(Number.isFinite) || elapsed < BOUNDARY_GUARD_MS ||
      elapsed >= MATCH_DURATION_MS - BOUNDARY_GUARD_MS || rtt < 0 || rtt > RPC_ROUNDTRIP_LIMIT_MS ||
      own < 0 || own >= 500 || peer < 0 || peer >= PEER_AGE_LIMIT_MS ||
      !t.localSamplePresent || !t.realtimeFresh || !t.resultsCurrent) return SPRINT_RPC_NORMAL_MS;
  // Include response latency and scheduled sleep at the opening edge. A slow
  // request must never be scheduled immediately before a protected interval.
  const next = elapsed + rtt + SPRINT_RPC_QUIET_MS;
  for (let i = 0; i < 8; i++) {
    const start = 150000 + i * 120000, end = start + 30000;
    if (next >= start - BOUNDARY_GUARD_MS && elapsed <= end + BOUNDARY_GUARD_MS) return SPRINT_RPC_NORMAL_MS;
  }
  return SPRINT_RPC_QUIET_MS;
}

// A single recovered packet does not immediately switch back to quiet mode.
export class SprintRpcPacer {
  private eligible = 0;
  next(t: SprintRpcTiming): number {
    if (sprintRpcDelay(t) === SPRINT_RPC_NORMAL_MS) { this.reset(); return SPRINT_RPC_NORMAL_MS; }
    this.eligible = Math.min(3, this.eligible + 1);
    return this.eligible >= 3 ? SPRINT_RPC_QUIET_MS : SPRINT_RPC_NORMAL_MS;
  }
  reset(): void { this.eligible = 0; }
}
