// MP-04a: a conservative server clock. RPC timestamps are generated between
// request dispatch and receipt; never let a midpoint estimate start a game early.
// Local elapsed time uses performance.now(), not the device's wall clock.
export interface ServerClockReading {
  readonly lowerMs: number;
  readonly estimateMs: number;
  readonly upperMs: number;
  readonly uncertaintyMs: number;
  readonly lastRttMs: number;
  readonly sampleAgeMs: number;
}

interface Sample { server: number; received: number; lower: number; upper: number; rtt: number }
const WINDOW_MS = 15_000;
const MAX_SAMPLES = 12;
const MAX_RTT_MS = 5_000;

export class ServerClock {
  private samples: Sample[] = [];
  private last: Sample | undefined;
  private floorOffset = -Infinity;
  constructor(private readonly monotonicNow: () => number = () => performance.now()) {}

  observe(server: number, sent: number, received: number): boolean {
    const rtt = received - sent;
    if (!Number.isSafeInteger(server) || server <= 0 || !Number.isFinite(sent) || !Number.isFinite(received) ||
        sent < 0 || rtt < 0 || rtt > MAX_RTT_MS || received > this.monotonicNow() ||
        (this.last && (server <= this.last.server || received < this.last.received))) return false;
    const sample = {server, received, lower: server-received, upper: server-sent, rtt};
    // Inconsistent time intervals can indicate a server clock adjustment or
    // suspend/resume. Do not advance the start clock from an inconsistent sample.
    if (sample.upper < this.floorOffset) return false;
    this.samples = this.samples.filter(s => received-s.received <= WINDOW_MS);
    // Reject a forward outlier against recent observations as well. A tiny
    // allowance covers clock granularity and normal oscillator drift.
    if (this.samples.some(s => sample.lower > s.upper + 25)) return false;
    this.floorOffset = Math.max(this.floorOffset, sample.lower);
    this.samples.push(sample);
    this.samples = this.samples.slice(-MAX_SAMPLES);
    this.last = sample;
    return true;
  }

  reading(): ServerClockReading | null {
    const last = this.last;
    const now = this.monotonicNow();
    if (!last || !Number.isFinite(now) || now < last.received) return null;
    const recent = this.samples.filter(s => now-s.received <= WINDOW_MS);
    const upperOffset = Math.max(this.floorOffset, Math.min(...(recent.length ? recent : [last]).map(s=>s.upper)));
    const lowerMs = now+this.floorOffset;
    const upperMs = now+upperOffset;
    return { lowerMs, upperMs, estimateMs: lowerMs+(upperMs-lowerMs)/2,
      uncertaintyMs: (upperMs-lowerMs)/2, lastRttMs: last.rtt, sampleAgeMs: now-last.received };
  }

  /** A lower bound for starts, not a guarantee of absolute UTC accuracy. */
  serverNow(): number | null { return this.reading()?.lowerMs ?? null; }
}
