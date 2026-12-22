import { validCode, type Command, type GameId, type LobbyBackend, type Reply } from './lobby';
import { MULTIPLAYER_PROTOCOL } from './protocol';

// Future server contract: authenticated RPCs, server-owned room state and clock.
// No network request or authentication at import time. Never use a service-role key.
export interface SupabaseLobbyOptions {
  url: string;
  publicKey: string;
  accessToken: () => Promise<string>;
  game: GameId;
  fetcher?: typeof fetch;
  onWatchError: (error: unknown) => void;
}
export class SupabaseLobby implements LobbyBackend {
  constructor(private readonly options: SupabaseLobbyOptions) {}
  private async rpc(code: string, command: Command | { type: 'read' }): Promise<Reply> {
    if (!validCode(code)) throw Error('Ongeldige kamercode.');
    const o = this.options;
    const url = new URL(o.url);
    if (url.protocol !== 'https:') throw Error('Supabase vereist HTTPS.');
    const token = await o.accessToken();
    if (!token) throw Error('Geen online spelerssessie.');
    const response = await (o.fetcher ?? fetch)(new URL('/rest/v1/rpc/gtb_lobby_v1', url), {
      method: 'POST', headers: { apikey: o.publicKey, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_version: MULTIPLAYER_PROTOCOL, p_code: code, p_game: o.game, p_command: command }),
    });
    if (!response.ok) throw Error(`Online lobby niet beschikbaar (${response.status}).`);
    const reply = await response.json() as Reply;
    if (!reply || !Number.isFinite(reply.now) || !('room' in reply)) throw Error('Ongeldig lobbyantwoord.');
    if (reply.error) throw Error(reply.error);
    return reply;
  }
  request(code: string, command: Command): Promise<Reply> { return this.rpc(code, command); }
  // Temporary polling for lobby only; gameplay will use realtime transport.
  watch(code: string, listener: (reply: Reply) => void): () => void {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const poll = async () => {
      try { const reply = await this.rpc(code, { type: 'read' }); if (!stopped) listener(reply); }
      catch (error) { if (!stopped) this.options.onWatchError(error); }
      finally { if (!stopped) timer = setTimeout(() => void poll(), 1500); }
    };
    void poll();
    return () => { stopped = true; if (timer !== undefined) clearTimeout(timer); };
  }
}

export const onlineConfigured = () => Boolean(import.meta.env.VITE_GTB_SUPABASE_URL && import.meta.env.VITE_GTB_SUPABASE_KEY);
export function onlineLobby(game: GameId, onWatchError: (error: unknown) => void) {
  const url = String(import.meta.env.VITE_GTB_SUPABASE_URL ?? '');
  const publicKey = String(import.meta.env.VITE_GTB_SUPABASE_KEY ?? '');
  let session: { access_token: string; user: { id: string }; expires_in: number } | undefined;
  let pending: Promise<string> | undefined;
  let expires = 0;
  const accessToken = async () => {
    if (session && Date.now() < expires) return session.access_token;
    if (session) throw Error('Online sessie verlopen. Open de lobby opnieuw.');
    if (!pending) pending = (async () => {
      if (!onlineConfigured() || new URL(url).protocol !== 'https:') throw Error('Online lobby niet geconfigureerd.');
      const response = await fetch(new URL('/auth/v1/signup', url), { method: 'POST', headers: { apikey: publicKey, 'Content-Type': 'application/json' }, body: JSON.stringify({ data: {} }) });
      if (!response.ok) throw Error(`Anonieme aanmelding mislukt (${response.status}).`);
      session = await response.json() as NonNullable<typeof session>;
      if (!session?.access_token || !session.user?.id) throw Error('Geen online spelerssessie.');
      expires = Date.now() + session.expires_in * 1000 - 10000;
      return session.access_token;
    })().finally(() => { pending = undefined; });
    return pending;
  };
  return { backend: new SupabaseLobby({ url, publicKey, accessToken, game, onWatchError }), identify: async () => { await accessToken(); return session!.user.id; } };
}
