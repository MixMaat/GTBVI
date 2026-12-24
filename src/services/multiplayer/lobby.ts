export type GameId = 'sprint8' | 'vluchten';
export type Trainer = 'none' | 'real' | 'simulator';
export interface Player { id: string; name: string; ftp: number; rider?: string; trainer: Trainer; ready: boolean }
export interface Settings { game: GameId; duration: number; simulator: boolean }
export interface Room { code: string; host: string; players: Player[]; settings: Settings; startsAt: number | null }
export type Command = { type: 'join' | 'create'; name: string; ftp: number; rider?: string } | { type: 'leave' } | { type: 'trainer'; trainer: Trainer } | { type: 'ready'; ready: boolean } | { type: 'settings'; settings: Settings } | { type: 'start' };
export type Reply = { room: Room | null; now: number; error?: string };
export interface LobbyBackend { request(code: string, command: Command): Promise<Reply>; watch(code: string, listener: (reply: Reply) => void): () => void }
export const validCode = (code: string): boolean => /^[A-Z0-9]{6}$/.test(code);
export function newRoom(code: string, host: string, game: GameId): Room { return { code, host, players: [], settings: { game, duration: 5, simulator: true }, startsAt: null }; }
export function apply(room: Room, id: string, cmd: Command, now: number): Room {
  const r = structuredClone(room); const p = r.players.find(x => x.id === id);
  const reset = () => { r.startsAt = null; r.players.forEach(x => { x.ready = false; }); };
  if ((cmd.type === 'join' || cmd.type === 'create')) {
    if (p) return r;
    if (r.startsAt !== null || r.players.length >= 2) throw Error('Kamer is vol of gestart.');
    if (typeof cmd.name !== 'string' || !cmd.name.trim() || cmd.name.length > 40 || !Number.isFinite(cmd.ftp) || cmd.ftp < 1 || cmd.ftp > 2000) throw Error('Ongeldig profiel.');
    r.players.push({ id, name: cmd.name.trim(), ftp: cmd.ftp, ...(cmd.rider && ['player','maya','axel','dante','kai','luna','sofia','victor','fugitive'].includes(cmd.rider) ? { rider: cmd.rider } : {}), trainer: 'none', ready: false }); reset(); return r;
  }
  if (!p) throw Error('Je bent geen deelnemer.');
  if (cmd.type === 'leave') { r.players = r.players.filter(x => x.id !== id); if (r.host === id) r.host = r.players[0]?.id ?? ''; reset(); return r; }
  if (cmd.type === 'trainer') { if (!['none','real','simulator'].includes(cmd.trainer)) throw Error('Ongeldige trainer.'); if (p.trainer !== cmd.trainer) { p.trainer = cmd.trainer; reset(); } return r; }
  if (r.startsAt !== null && now < r.startsAt) throw Error('Countdown loopt.');
  if (cmd.type === 'settings') {
    if (id !== r.host) throw Error('Alleen de host kan instellingen wijzigen.');
    const s = cmd.settings;
    if (!s || s.game !== r.settings.game || ![5,10,15,20].includes(s.duration) || typeof s.simulator !== 'boolean') throw Error('Ongeldige instellingen.');
    r.settings = { ...s }; reset();
  } else if (cmd.type === 'ready') {
    if (typeof cmd.ready !== 'boolean' || (cmd.ready && (p.trainer === 'none' || (p.trainer === 'simulator' && !r.settings.simulator)))) throw Error('Verbind een toegestane trainer.');
    r.startsAt = null; p.ready = cmd.ready;
  } else if (cmd.type === 'start') {
    if (id !== r.host || r.players.length !== 2 || !r.players.every(x => x.ready)) throw Error('Beide spelers moeten gereed zijn.');
    r.startsAt = now + 5000;
  } else throw Error('Onbekend commando.');
  return r;
}
