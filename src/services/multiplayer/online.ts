import type { ChaseExchange, ChaseReply } from './chase';
import type { CoopExchange } from './vault-coop';
import type { MatchExchange, MatchReply } from './sprint-match';
import { validCode, type Command, type GameId, type LobbyBackend, type Reply } from './lobby';
import { MULTIPLAYER_PROTOCOL } from './protocol';
import { LobbySession, validateLobbyReply, type LobbySessionSnapshot } from './session';
import { OnlineIdentity, type IdentityOptions } from './identity';
import { validateVaultReply } from './vault-wire';
import { ServerClock, type ServerClockReading } from './server-clock';
import { LobbyRealtime, type LobbyRealtimeOptions } from './lobby-realtime';
import { LobbyPoller, lobbyPollDelay } from './lobby-poller';
import { MATCH_STATUS_POLL_MS } from './match-realtime';
// MP-04d3a: optional passive network probe
import { telemetryDebugEnabled, type MatchTelemetrySample } from './match-telemetry';
import { SprintNetworkProbe } from './sprint-network-probe';
import { matchRpcRejection } from './match-rejection'; // MP-04e1

// Future server contract: authenticated RPCs, server-owned room state and clock.
// No network request or authentication at import time. Never use a service-role key.
export interface SupabaseLobbyOptions {
  url: string;
  publicKey: string;
  accessToken: () => Promise<string>;
  game: GameId;
  fetcher?: typeof fetch;
  onWatchError: (error: unknown) => void;
  realtime?: Pick<LobbyRealtimeOptions, 'identify' | 'socketFactory' | 'timers'>;
  sprintNetwork?: SprintNetworkProbe;
}
export class SupabaseLobby implements LobbyBackend {
  private readonly sessions = new Map<string, LobbySession>();
  // MP-04a: per-room time observations, independent of game type.
  private readonly clocks = new Map<string, ServerClock>();
  observeServerTime(code: string, server: number, sent: number, received: number): void {
    if (!validCode(code)) return;
    let clock = this.clocks.get(code);
    if (!clock) { clock = new ServerClock(); this.clocks.set(code, clock); }
    clock.observe(server, sent, received);
  }
  clockReading(code: string): ServerClockReading | null { return this.clocks.get(code)?.reading() ?? null; }
  serverNow(code: string): number | null { return this.clocks.get(code)?.serverNow() ?? null; }
  constructor(private readonly options: SupabaseLobbyOptions) {}
  private sessionFor(code: string): LobbySession {
    let session = this.sessions.get(code);
    if (!session) { session = new LobbySession(code, this.options.game); this.sessions.set(code, session); }
    return session;
  }
  sessionSnapshot(code: string): LobbySessionSnapshot | null { return this.sessions.get(code)?.snapshot() ?? null; }
  // MP-03b: fresh read before opening a specific match; no join or reset.
  async readMatch(code: string): Promise<Reply> {
    const reply = await this.rpc(code, { type: 'read' });
    validateLobbyReply(reply, code, this.options.game);
    return reply;
  }
  // MP-04c: status checks never issue a join, start or gameplay command.
  watchMatch(code: string, start: number, listener: (reply: Reply) => void, telemetryPeers?: readonly string[], onTelemetry?: (sample: MatchTelemetrySample) => void): () => void {
    let stopped = false;
    const network = this.options.sprintNetwork?.begin(telemetryDebugEnabled());
    const rt = this.options.realtime;
    const poller = new LobbyPoller(async () => {
      const reply = await this.rpc(code, { type: 'read' }, true);
      if (!stopped) listener(reply);
    }, () => MATCH_STATUS_POLL_MS, rt?.timers);
    const realtime = rt ? new LobbyRealtime({
      url: this.options.url, publicKey: this.options.publicKey, code, matchStart: start,
      accessToken: this.options.accessToken, identify: rt.identify,
      ...(rt.socketFactory ? { socketFactory: rt.socketFactory } : {}),
      ...(rt.timers ? { timers: rt.timers } : {}),
      ...(telemetryPeers ? { telemetryPeers } : {}),
      ...(network ? { onTelemetry: (sample: MatchTelemetrySample) => {
        network.observeTelemetry(sample.sender, sample.at);
        onTelemetry?.(sample);
      } } : onTelemetry ? { onTelemetry } : {}),
      onHint: () => poller.wake(), onJoined: () => poller.wake(), onFallback: () => poller.wake(),
    }) : undefined;
    poller.start();
    realtime?.start();
    return () => { stopped = true;
      try { poller.stop(); realtime?.stop(); } finally { this.options.sprintNetwork?.end(network); }
    };
  }
  private async rpc(code: string, command: Command | { type: 'read' }, matchStatus = false): Promise<Reply> {
    if (!validCode(code)) throw Error('Ongeldige kamercode.');
    const o = this.options;
    const url = new URL(o.url);
    if (url.protocol !== 'https:') throw Error('Supabase vereist HTTPS.');
    const token = await o.accessToken();
    if (!token) throw Error('Geen online spelerssessie.');
    const sentAt = performance.now();
    const response = await (o.fetcher ?? fetch)(new URL('/rest/v1/rpc/gtb_lobby_v1', url), {
      method: 'POST', headers: { apikey: o.publicKey, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_version: MULTIPLAYER_PROTOCOL, p_code: code, p_game: o.game, p_command: command }),
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw Error(`Online lobby niet beschikbaar (${response.status}).`);
    const reply = await response.json() as Reply;
    const receivedAt = performance.now();
    // Only the status watcher may receive an authoritative room rejection.
    // HTTP failures, malformed data and other callers retain their old behaviour.
    if (matchStatus && command.type === 'read' && reply && reply.room === null && Number.isSafeInteger(reply.now) &&
        typeof reply.error === 'string' && ['Kamer niet gevonden.', 'Je bent geen deelnemer.', 'Kamer hoort bij een ander spel.'].includes(reply.error)) return reply;
    validateLobbyReply(reply, code, this.options.game);
    if (reply.room && !matchStatus) this.observeServerTime(code, reply.now, sentAt, receivedAt);
    return reply;
  }
  async request(code: string, command: Command): Promise<Reply> {
    return this.sessionFor(code).command(command, () => this.rpc(code, command));
  }
  // MP-04b: hints wake the existing validated read path. Gameplay RPCs are unchanged.
  watch(code: string, listener: (reply: Reply) => void): () => void {
    const session = this.sessionFor(code);
    let stopped = false;
    let readOK = false;
    let realtime: LobbyRealtime | undefined;
    const rt = this.options.realtime;
    const poller = new LobbyPoller(async () => {
      const ticket = session.beginRead();
      readOK = false;
      try {
        if (ticket) {
          const reply = await this.rpc(code, { type: 'read' });
          if (!stopped && session.acceptRead(ticket, reply)) {
            readOK = reply.room !== null;
            if (!reply.room) realtime?.stop();
            try { listener(reply); } catch (error) { this.options.onWatchError(error); }
          }
        }
      } catch (error) { if (!stopped && ticket && session.isCurrent(ticket)) this.options.onWatchError(error); }
    }, () => lobbyPollDelay(realtime?.proven === true, readOK && session.snapshot()?.phase === 'lobby'), rt?.timers);
    if (rt) realtime = new LobbyRealtime({
      url: this.options.url, publicKey: this.options.publicKey, code,
      accessToken: this.options.accessToken, identify: rt.identify,
      ...(rt.socketFactory ? { socketFactory: rt.socketFactory } : {}),
      ...(rt.timers ? { timers: rt.timers } : {}),
      onHint: () => poller.wake(), onFallback: () => poller.wake(),
    });
    poller.start();
    realtime?.start();
    return () => { stopped = true; poller.stop(); realtime?.stop(); };
  }
}

export const onlineConfigured = () => Boolean(import.meta.env.VITE_GTB_SUPABASE_URL && import.meta.env.VITE_GTB_SUPABASE_KEY);
export function onlineLobby(game: GameId, onWatchError: (error: unknown) => void) {
  const url = String(import.meta.env.VITE_GTB_SUPABASE_URL ?? '');
  const publicKey = String(import.meta.env.VITE_GTB_SUPABASE_KEY ?? '');
  return createOnlineLobby(game, onWatchError, { url, publicKey }, true);
}

// Dependency injection for transport tests; same production path for every game.
export function createOnlineLobby(game: GameId, onWatchError: (error: unknown) => void, options: IdentityOptions, enableRealtime = false) {
  const { url, publicKey } = options;
  const identity = new OnlineIdentity(options);
  const accessToken = () => identity.accessToken();
  const sprintNetwork = game === 'sprint8' ? new SprintNetworkProbe() : undefined;
  const rpcFetch = sprintNetwork ? sprintNetwork.wrapFetch(identity.fetchRpc) : identity.fetchRpc;
  const exchange: MatchExchange = async (code, start, sample) => {
    const response = await rpcFetch(new URL('/rest/v1/rpc/gtb_sprint_match_v1', url), {
      method: 'POST', headers: { apikey: publicKey, Authorization: `Bearer ${await accessToken()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_code: code, p_start: start, p_sample: sample }), signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) {
      const detail = await response.json().catch(() => null) as { message?: string; code?: string } | null;
      // MP-04d3b: diagnose a rejected Sprint RPC; never ignore/retry it.
      // Only allow known SQL messages and a safe SQLSTATE; no payload or IDs.
      if (telemetryDebugEnabled()) {
        const known = ['Wedstrijd niet actief', 'Geen deelnemer', 'Ongeldige aanvraag', 'Ongeldige meting', 'Meting buiten bereik'];
        const reason = typeof detail?.message === 'string' && known.includes(detail.message) ? detail.message : 'unclassified';
        const sqlstate = typeof detail?.code === 'string' && /^[A-Z0-9]{5}$/.test(detail.code) ? detail.code : 'unknown';
        console.info('[GTBVI MP-04d3b] Sprint RPC error', JSON.stringify({ status: response.status, sqlstate, reason }));
      }
      const rejection = matchRpcRejection('sprint', response.status, detail);
      if (rejection) throw rejection;
      throw Error(`Wedstrijdverbinding (${response.status}): ${detail?.message ?? "Onbekende fout"}`);
    }
    const reply = await response.json() as MatchReply;
    if (!Number.isFinite(reply.now) || !Array.isArray(reply.players)) throw Error('Ongeldig wedstrijdantwoord.');
    return reply;
  };
  const coop: CoopExchange = async (code,start,input,state) => {
    const response=await rpcFetch(new URL('/rest/v1/rpc/gtb_vault_coop_v1',url),{method:'POST',headers:{apikey:publicKey,Authorization:`Bearer ${await accessToken()}`,'Content-Type':'application/json'},body:JSON.stringify({p_code:code,p_start:start,p_input:input,p_state:state}),signal:AbortSignal.timeout(5000)});
    if(!response.ok){
      const detail = response.status === 400 ? await response.json().catch(() => null) : null;
      const rejection = matchRpcRejection('coop', response.status, detail);
      if (rejection) throw rejection;
      throw Error(`Co-op verbinding (${response.status})`);
    }
    return validateVaultReply(await response.json());
  };
  const chase: ChaseExchange = async (code,start,input,state) => {
    const response=await rpcFetch(new URL('/rest/v1/rpc/gtb_chase_v1',url),{method:'POST',headers:{apikey:publicKey,Authorization:`Bearer ${await accessToken()}`,'Content-Type':'application/json'},body:JSON.stringify({p_code:code,p_start:start,p_input:input,p_state:state}),signal:AbortSignal.timeout(5000)});
    if(!response.ok){
      const detail = response.status === 400 ? await response.json().catch(() => null) : null;
      const rejection = matchRpcRejection('chase', response.status, detail);
      if (rejection) throw rejection;
      throw Error(`Vluchten verbinding (${response.status})`);
    }
    return await response.json() as ChaseReply;
  };
  return { exchange, coop, chase,
    backend: new SupabaseLobby({ url, publicKey, accessToken, game, onWatchError, fetcher: rpcFetch,
      ...(sprintNetwork ? { sprintNetwork } : {}),
      ...(enableRealtime ? { realtime: { identify: () => identity.identify() } } : {}) }),
    identify: () => identity.identify(),
  };
}
