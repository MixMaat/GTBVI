import { validCode, vaultRoles, type Command, type GameId, type Reply } from './lobby';
import { MULTIPLAYER_PROTOCOL } from './protocol';

// V1 identifies a match by the server's room code and start timestamp.
// This key is for client correlation only: it is not a new server-issued UUID.
export interface LobbySessionSnapshot {
  readonly protocol: typeof MULTIPLAYER_PROTOCOL;
  readonly game: GameId;
  readonly code: string;
  readonly phase: 'outside' | 'lobby' | 'countdown' | 'started';
  readonly matchId: string | null;
  readonly startsAt: number | null;
  readonly playerIds: readonly string[];
  readonly host: string | null;
  readonly serverNow: number;
}

export function validateLobbyReply(reply: Reply, code: string, game: GameId): void {
  const invalid = () => Error('Ongeldig lobbyantwoord.');
  if (!reply || typeof reply !== 'object' || !Number.isSafeInteger(reply.now) || !('room' in reply)) throw invalid();
  if (reply.error) throw Error(reply.error);
  const r = reply.room;
  if (r === null) return;
  if (!r || r.code !== code || r.settings?.game !== game || typeof r.settings.simulator !== 'boolean' ||
      ![5, 10, 15, 20].includes(r.settings.duration) || !Array.isArray(r.players) ||
      r.players.length < 1 || r.players.length > 2 || typeof r.host !== 'string') throw invalid();
  const roles = vaultRoles(game);
  if (roles && r.settings.hostRole !== undefined && !roles.includes(r.settings.hostRole)) throw invalid();
  const ids = new Set<string>();
  for (const p of r.players) {
    if (!p || typeof p.id !== 'string' || !p.id || ids.has(p.id) || typeof p.name !== 'string' ||
        !Number.isFinite(p.ftp) || p.ftp < 1 || p.ftp > 2000 || typeof p.ready !== 'boolean' ||
        !['none', 'real', 'simulator'].includes(p.trainer) ||
        (p.ready && (p.trainer === 'none' || (p.trainer === 'simulator' && !r.settings.simulator)))) throw invalid();
    ids.add(p.id);
  }
  if (!ids.has(r.host)) throw invalid();
  if (r.startsAt !== null && (!Number.isSafeInteger(r.startsAt) || r.startsAt <= 0 ||
      r.players.length !== 2 || !r.players.every(p => p.ready))) throw invalid();
}

interface ReadTicket { readonly generation: number; readonly order: number }

// One instance per backend/room. A mutation invalidates outstanding reads
// immediately, even when it ultimately fails. Commands are not automatically retried.
export class LobbySession {
  private generation = 0;
  private readOrder = 0;
  private acceptedRead = 0;
  private pending = 0;
  private startPending = false;
  private tail: Promise<void> = Promise.resolve();
  private current: LobbySessionSnapshot | null = null;

  constructor(private readonly code: string, private readonly game: GameId) {
    if (!validCode(code)) throw Error('Ongeldige kamercode.');
  }

  snapshot(): LobbySessionSnapshot | null {
    return this.current ? { ...this.current, playerIds: [...this.current.playerIds] } : null;
  }

  beginRead(): ReadTicket | null {
    return this.pending ? null : { generation: this.generation, order: ++this.readOrder };
  }

  isCurrent(ticket: ReadTicket): boolean {
    return this.pending === 0 && ticket.generation === this.generation && ticket.order > this.acceptedRead;
  }

  acceptRead(ticket: ReadTicket, reply: Reply): boolean {
    if (!this.isCurrent(ticket)) return false;
    this.accept(reply);
    this.acceptedRead = ticket.order;
    return true;
  }

  command(command: Command, execute: () => Promise<Reply>): Promise<Reply> {
    if (command.type === 'start' && this.startPending) return Promise.reject(Error('Wedstrijdstart loopt al.'));
    if (command.type === 'start') this.startPending = true;
    this.generation++;
    this.pending++;
    const result = this.tail.then(async () => {
      try {
        const reply = await execute();
        this.accept(reply, command.type === 'leave');
        return reply;
      } finally {
        this.pending--;
        if (command.type === 'start') this.startPending = false;
      }
    });
    this.tail = result.then(() => undefined, () => undefined);
    return result;
  }

  private accept(reply: Reply, left = false): void {
    validateLobbyReply(reply, this.code, this.game);
    const r = left ? null : reply.room;
    const start = r?.startsAt ?? null;
    this.current = {
      protocol: MULTIPLAYER_PROTOCOL, game: this.game, code: this.code,
      phase: !r ? 'outside' : start === null ? 'lobby' : start > reply.now ? 'countdown' : 'started',
      matchId: start === null ? null : `${this.game}:${this.code}:${start}`,
      startsAt: start, playerIds: r?.players.map(p => p.id) ?? [], host: r?.host ?? null, serverNow: reply.now,
    };
  }
}
