// Single-flight read scheduling. Broadcasts are only wake-up hints; authoritative
// reads, command ordering and safety validation stay in their existing layers.
export const LOBBY_POLL_MS = 1500;
export const LOBBY_IDLE_REALTIME_MS = 3000;
export const LOBBY_HINT_COALESCE_MS = 250;
export function lobbyPollDelay(proven: boolean, idle: boolean): number {
  return proven && idle ? LOBBY_IDLE_REALTIME_MS : LOBBY_POLL_MS;
}
export interface LobbyTimers {
  after(fn: () => void, ms: number): () => void;
  every(fn: () => void, ms: number): () => void;
}
export const lobbyTimers: LobbyTimers = {
  after(fn, ms) { const id = setTimeout(fn, ms); return () => clearTimeout(id); },
  every(fn, ms) { const id = setInterval(fn, ms); return () => clearInterval(id); },
};
export class LobbyPoller {
  private timer: (() => void) | undefined;
  private stopped = false;
  private started = false;
  private running = false;
  private queued = false;
  private urgent = false;
  constructor(private readonly read: () => Promise<void>, private readonly delay: () => number, private readonly timers: LobbyTimers = lobbyTimers) {}
  start(): void {
    if (this.stopped || this.started) return;
    this.started = true;
    void this.run();
  }
  wake(): void {
    if (this.stopped || !this.started) return;
    if (this.running) { this.queued = true; return; }
    if (this.urgent) return;
    this.schedule(LOBBY_HINT_COALESCE_MS, true);
  }
  stop(): void {
    this.stopped = true;
    this.timer?.();
    this.timer = undefined;
  }
  private schedule(ms: number, urgent: boolean): void {
    if (this.stopped) return;
    this.timer?.();
    this.urgent = urgent;
    this.timer = this.timers.after(() => {
      this.timer = undefined;
      this.urgent = false;
      void this.run();
    }, ms);
  }
  private async run(): Promise<void> {
    if (this.stopped || this.running) return;
    this.running = true;
    try { await this.read(); } catch { /* caller handles read errors; keep polling */ }
    finally {
      this.running = false;
      const queued = this.queued;
      this.queued = false;
      if (!this.stopped) this.schedule(queued ? LOBBY_HINT_COALESCE_MS : this.delay(), queued);
    }
  }
}
