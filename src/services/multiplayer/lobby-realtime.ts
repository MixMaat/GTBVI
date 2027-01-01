// MP-04b: a private, receive-only invalidation channel. Never carries game state,
// never advances the server clock, and never controls a trainer.
import { lobbyTimers, type LobbyTimers } from './lobby-poller';
import { MATCH_HINT_EVENT, MatchHintOrder, matchTopic } from './match-realtime';
import { MATCH_TELEMETRY_EVENT, MatchTelemetryOrder, telemetryDebugEnabled, type MatchTelemetrySample } from './match-telemetry';
export interface LobbyRealtimeOptions {
  url: string;
  publicKey: string;
  code: string;
  identify: () => Promise<string>;
  accessToken: () => Promise<string>;
  onHint: () => void;
  onFallback: () => void;
  // MP-04c: optional match-scoped receive-only channel.
  matchStart?: number;
  onJoined?: () => void;
  telemetryPeers?: readonly string[];
  onTelemetry?: (sample: MatchTelemetrySample) => void;
  socketFactory?: (url: string) => WebSocket;
  timers?: LobbyTimers;
}
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const codePattern = /^[A-Z0-9]{6}$/;
export const LOBBY_HINT_EVENT = 'room_changed';
export function lobbyTopic(code: string, user: string): string {
  if (!codePattern.test(code) || !uuid.test(user)) throw Error('Invalid lobby channel');
  return `realtime:gtbvi:lobby:v1:${code}:${user}`;
}
export function realtimeSocketUrl(base: string, key: string): string {
  const url = new URL('/realtime/v1/websocket', base);
  if (url.protocol !== 'https:' || !key || url.username || url.password) throw Error('Invalid realtime configuration');
  url.protocol = 'wss:';
  url.searchParams.set('apikey', key);
  url.searchParams.set('vsn', '1.0.0');
  return url.href;
}
function object(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}
export class LobbyRealtime {
  private stopped = false;
  private started = false;
  private generation = 0;
  private socket: WebSocket | undefined;
  private retry: (() => void) | undefined;
  private deadline: (() => void) | undefined;
  private heartbeat: (() => void) | undefined;
  private backoff = 5_000;
  private seenHint = false;
  get proven(): boolean { return this.seenHint; }
  private readonly timers: LobbyTimers;
  private readonly matchOrder: MatchHintOrder | undefined;
  private readonly telemetryOrder: MatchTelemetryOrder | undefined;
  private readonly telemetryDebug: boolean;
  constructor(private readonly o: LobbyRealtimeOptions) {
    this.timers = o.timers ?? lobbyTimers;
    this.matchOrder = o.matchStart === undefined ? undefined : new MatchHintOrder(o.matchStart);
    this.telemetryOrder = o.matchStart !== undefined && o.telemetryPeers ? new MatchTelemetryOrder(o.matchStart, o.telemetryPeers) : undefined;
    this.telemetryDebug = !!this.telemetryOrder && telemetryDebugEnabled();
  }
  start(): void {
    if (this.started || this.stopped) return;
    this.started = true;
    if (!this.o.socketFactory && typeof WebSocket === 'undefined') return;
    void this.connect();
  }
  stop(): void {
    if (this.stopped) return;
    this.stopped = true;
    this.clearConnection();
    if (this.telemetryDebug) console.info('[GTBVI MP-04d] summary', this.telemetryOrder?.snapshot());
  }
  private clearConnection(): void {
    this.generation++;
    this.retry?.();
    this.deadline?.();
    this.heartbeat?.();
    this.retry = this.deadline = this.heartbeat = undefined;
    const socket = this.socket;
    this.socket = undefined;
    if (socket) {
      socket.onopen = socket.onmessage = socket.onerror = socket.onclose = null;
      try { socket.close(); } catch { /* polling still works */ }
    }
    this.seenHint = false;
  }
  private fail(generation: number): void {
    if (this.stopped || generation !== this.generation) return;
    const wasProven = this.seenHint;
    this.clearConnection();
    const delay = this.backoff;
    this.backoff = Math.min(60_000, delay * 2);
    this.retry = this.timers.after(() => { this.retry = undefined; void this.connect(); }, delay);
    if (wasProven) this.o.onFallback();
  }
  private async connect(): Promise<void> {
    if (this.stopped) return;
    const g = ++this.generation;
    const current = () => !this.stopped && g === this.generation;
    const fail = () => this.fail(g);
    this.deadline = this.timers.after(fail, 10_000);
    try {
      const address = realtimeSocketUrl(this.o.url, this.o.publicKey);
      const uid = await this.o.identify();
      if (!current()) return;
      const topic = this.o.matchStart === undefined ? lobbyTopic(this.o.code, uid) : matchTopic(this.o.code, this.o.matchStart, uid);
      const token = await this.o.accessToken();
      if (!current()) return;
      if (!token) throw Error('Missing token');
      const ws = (this.o.socketFactory ?? (u => new WebSocket(u)))(address);
      this.socket = ws;
      let joined = false;
      let joinSent = false;
      let sequence = 0;
      let pendingHeartbeat: string | null = null;
      let checkingToken = false;
      const joinRef = '1';
      const send = (target: string, event: string, payload: object, ref: string, join_ref: string | null) => {
        if (!current() || ws.readyState !== 1) throw Error('Socket closed');
        ws.send(JSON.stringify({topic: target, event, payload, ref, join_ref}));
      };
      ws.onopen = () => {
        if (!current() || joinSent) return;
        joinSent = true;
        try {
          sequence = 1;
          send(topic, 'phx_join', {config: {private: true, broadcast: {ack: false, self: false}, presence: {enabled: false, key: ''}, postgres_changes: []}, access_token: token}, joinRef, joinRef);
        } catch { fail(); }
      };
      ws.onerror = fail;
      ws.onclose = fail;
      ws.onmessage = event => {
        if (!current() || typeof event.data !== 'string' || event.data.length > 16_384) return;
        let msg: unknown;
        try { msg = JSON.parse(event.data); } catch { return; }
        if (!object(msg) || !object(msg.payload)) return;
        const p = msg.payload;
        if (msg.topic === 'phoenix' && msg.event === 'phx_reply' && pendingHeartbeat !== null && msg.ref === pendingHeartbeat) {
          if (p.status === 'ok') pendingHeartbeat = null; else fail();
          return;
        }
        if (msg.topic !== topic || (msg.join_ref != null && msg.join_ref !== joinRef)) return;
        if (msg.event === 'phx_error' || msg.event === 'phx_close' || (msg.event === 'system' && (p.status === 'error' || p.status === 'timeout'))) { fail(); return; }
        if (msg.event === 'phx_reply' && msg.ref === joinRef && !joined && joinSent) {
          if (p.status !== 'ok') { fail(); return; }
          joined = true;
          this.deadline?.();
          this.deadline = undefined;
          this.heartbeat = this.timers.every(() => {
            if (!current()) return;
            if (pendingHeartbeat !== null || checkingToken) { fail(); return; }
            try {
              pendingHeartbeat = String(++sequence);
              send('phoenix', 'heartbeat', {}, pendingHeartbeat, null);
            } catch { fail(); return; }
            // Rejoin with a refreshed token rather than keeping old cached grants.
            checkingToken = true;
            void this.o.accessToken().then(next => {
              if (current() && next !== token) fail();
            }).catch(fail).finally(() => { checkingToken = false; });
          }, 20_000);
          this.o.onJoined?.();
          return;
        }
        // Telemetry is deliberately separate from status hints: never wake RPC,
        // mark the connection proven, advance safety/clock or modify game state.
        if (joined && msg.event === 'broadcast' && p.type === 'broadcast' && p.event === MATCH_TELEMETRY_EVENT) {
          const sample = this.telemetryOrder?.accept(p.payload, uid);
          if (sample) {
            const stats = this.telemetryOrder!.snapshot();
            if (this.telemetryDebug && (stats.accepted === 1 || stats.accepted % 30 === 0)) console.info('[GTBVI MP-04d] received', stats);
            try { this.o.onTelemetry?.(sample); } catch { /* diagnostic subscriber cannot affect status */ }
          }
          return;
        }
        if (joined && msg.event === 'broadcast' && p.type === 'broadcast' && object(p.payload) &&
            (this.matchOrder ? p.event === MATCH_HINT_EVENT && this.matchOrder.accept(p.payload) : p.event === LOBBY_HINT_EVENT && p.payload.v === 1)) {
          this.seenHint = true;
          this.backoff = 5_000;
          this.o.onHint();
        }
      };
    } catch { fail(); }
  }
}
