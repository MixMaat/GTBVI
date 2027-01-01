// MP-04d3a: passive measurement only. No scheduling, retry, safety or game inputs.
const REPORT_MS = 30_000;
type RpcKind = 'sprint' | 'lobbyRead';
type Counter = { started: number; completed: number; httpErrors: number; transportErrors: number; totalMs: number; maxMs: number; slow1000: number; slow2000: number };
const counter = (): Counter => ({ started: 0, completed: 0, httpErrors: 0, transportErrors: 0, totalMs: 0, maxMs: 0, slow1000: 0, slow2000: 0 });
const rounded = (n: number) => Math.round(n);
function summarize(c: Counter, elapsed: number) {
  const { totalMs, ...rest } = c;
  return { ...rest, pending: c.started - c.completed, maxMs: rounded(c.maxMs),
    meanMs: c.completed ? rounded(totalMs / c.completed) : null,
    perMinute: elapsed > 0 ? Math.round(c.started * 600_000 / elapsed) / 10 : null };
}
export class SprintNetworkSession {
  private readonly startedAt: number;
  private nextReport: number;
  private closed = false;
  private readonly counters = { sprint: counter(), lobbyRead: counter() };
  private readonly peers = new Map<string, { serverAt: number; localAt: number }>();
  private received = 0;
  private firstReceived: number | null = null;
  private lastReceived: number | null = null;
  private maxServerGap = 0;
  private maxArrivalGap = 0;
  constructor(private readonly now: () => number, private readonly report: (kind: 'progress' | 'summary', data: ReturnType<SprintNetworkSession['snapshot']>) => void) {
    this.startedAt = now();
    this.nextReport = this.startedAt + REPORT_MS;
  }
  snapshot() {
    const elapsed = Math.max(0, this.now() - this.startedAt);
    return { watchMs: rounded(elapsed), sprint: summarize(this.counters.sprint, elapsed), lobbyRead: summarize(this.counters.lobbyRead, elapsed),
      telemetry: { accepted: this.received, peersSeen: this.peers.size,
        firstAfterWatchMs: this.firstReceived === null ? null : rounded(this.firstReceived - this.startedAt),
        lastSilenceMs: rounded(Math.max(0, this.now() - (this.lastReceived ?? this.startedAt))),
        maxServerGapMs: rounded(this.maxServerGap), maxArrivalGapMs: rounded(this.maxArrivalGap) } };
  }
  private emit(kind: 'progress' | 'summary'): void {
    try { this.report(kind, this.snapshot()); } catch { /* diagnostics cannot affect play */ }
  }
  private maybeReport(): void {
    if (!this.closed && this.now() >= this.nextReport) {
      this.nextReport = this.now() + REPORT_MS;
      this.emit('progress');
    }
  }
  // Called after the existing ordering/identity validation. No raw metrics stored.
  observeTelemetry(peer: string, serverAt: number): void {
    if (this.closed || !Number.isSafeInteger(serverAt)) return;
    const localAt = this.now();
    const previous = this.peers.get(peer);
    if (previous && serverAt <= previous.serverAt) return;
    if (previous) {
      this.maxServerGap = Math.max(this.maxServerGap, serverAt - previous.serverAt);
      this.maxArrivalGap = Math.max(this.maxArrivalGap, localAt - previous.localAt);
    }
    this.peers.set(peer, { serverAt, localAt });
    this.received++;
    this.firstReceived ??= localAt;
    this.lastReceived = localAt;
    this.maybeReport();
  }
  // One observation per actual fetchRpc invocation; HTTP response headers, not JSON validation.
  beginRpc(kind: RpcKind): (outcome: 'ok' | 'http' | 'transport') => void {
    const c = this.counters[kind];
    const at = this.now();
    c.started++;
    let completed = false;
    return outcome => {
      if (completed || this.closed) return;
      completed = true;
      const ms = Math.max(0, this.now() - at);
      c.completed++;
      if (outcome === 'http') c.httpErrors++;
      if (outcome === 'transport') c.transportErrors++;
      c.totalMs += ms;
      c.maxMs = Math.max(c.maxMs, ms);
      if (ms >= 1000) c.slow1000++;
      if (ms >= 2000) c.slow2000++;
      this.maybeReport();
    };
  }
  stop(): void {
    if (this.closed) return;
    this.closed = true;
    this.emit('summary');
    this.peers.clear();
  }
}
// One probe per online Sprint lobby instance. A stale completion cannot enter a new session.
export class SprintNetworkProbe {
  private active: SprintNetworkSession | undefined;
  constructor(private readonly now = () => performance.now(),
    private readonly report: ConstructorParameters<typeof SprintNetworkSession>[1] = (kind, data) => console.info('[GTBVI MP-04d3a]', kind, JSON.stringify(data))) {}
  begin(enabled: boolean): SprintNetworkSession | undefined {
    this.active?.stop();
    this.active = enabled ? new SprintNetworkSession(this.now, this.report) : undefined;
    return this.active;
  }
  end(session: SprintNetworkSession | undefined): void {
    if (!session) return;
    session.stop();
    if (this.active === session) this.active = undefined;
  }
  wrapFetch(fetcher: typeof fetch): typeof fetch {
    return (input, init) => {
      const active = this.active;
      if (!active || !(input instanceof URL)) return fetcher(input, init);
      const kind = input.pathname === '/rest/v1/rpc/gtb_sprint_match_v1' ? 'sprint' :
        input.pathname === '/rest/v1/rpc/gtb_lobby_v1' ? 'lobbyRead' : undefined;
      if (!kind) return fetcher(input, init);
      // Only count lobby READ requests (not leave, settings, etc.). Never retain the body.
      if (kind === 'lobbyRead') {
        try {
          if (typeof init?.body !== 'string' || JSON.parse(init.body)?.p_command?.type !== 'read') return fetcher(input, init);
        } catch { return fetcher(input, init); }
      }
      const done = active.beginRpc(kind);
      return (async () => {
        try { const response = await fetcher(input, init); done(response.ok ? 'ok' : 'http'); return response; }
        catch (error) { done('transport'); throw error; }
      })();
    };
  }
}
