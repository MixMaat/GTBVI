import { apply, newRoom, validCode, type Command, type GameId, type LobbyBackend, type Reply, type Room } from './lobby';
// Same-origin test backend. Web Locks serialize updates across tabs; no internet required.
export class LocalLobby implements LobbyBackend {
  constructor(readonly id: string, private readonly game: GameId) {}
  private key(code: string): string { return `gtb-lobby-v1:${code}`; }
  async request(code: string, command: Command): Promise<Reply> {
    if (!validCode(code)) throw Error('Ongeldige kamercode.');
    if (!navigator.locks) throw Error('Lokale lobby vereist Web Locks (bijvoorbeeld Chrome).');
    return navigator.locks.request(this.key(code), () => {
      const raw = localStorage.getItem(this.key(code));
      const old = raw ? JSON.parse(raw) as Room : null;
      if (old && command.type === 'create') throw Error('Kamercode bestaat al.');
      if (!old && command.type !== 'create') throw Error('Kamer niet gevonden.');
      if (old && old.settings.game !== this.game) throw Error('Kamer hoort bij een ander spel.');
      const room = apply(old ?? newRoom(code, this.id, this.game), this.id, command, Date.now());
      if (room.players.length) localStorage.setItem(this.key(code), JSON.stringify(room)); else localStorage.removeItem(this.key(code));
      return { room: room.players.length ? room : null, now: Date.now() };
    });
  }
  watch(code: string, listener: (reply: Reply) => void): () => void {
    const update = () => { const raw = localStorage.getItem(this.key(code)); listener({ room: raw ? JSON.parse(raw) as Room : null, now: Date.now() }); };
    const onStorage = (e: StorageEvent) => { if (e.key === this.key(code)) update(); };
    window.addEventListener('storage', onStorage); update(); return () => window.removeEventListener('storage', onStorage);
  }
}
