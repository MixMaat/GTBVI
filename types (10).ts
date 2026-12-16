// Multiplayer is OPTIONEEL. Offline spellen mogen hier nooit van afhangen.
// Een spel met kind 'offline' krijgt geen multiplayer-sessie, ook niet als die beschikbaar is.

export type MultiplayerStatus = 'offline' | 'connecting' | 'online';

export interface MultiplayerSession {
  readonly code: string;
  readonly isHost: boolean;
  send<T>(event: string, payload: T): void;
  on<T>(event: string, handler: (payload: T) => void): () => void;
  serverNow(): number;
}

export interface MultiplayerService {
  readonly status: MultiplayerStatus;
  /** Null zolang er geen kamer is. Een offline spel krijgt altijd null. */
  session(): MultiplayerSession | null;
}

/** Terugval als multiplayer niet beschikbaar is: altijd offline, geen sessie. */
export const OFFLINE_MULTIPLAYER: MultiplayerService = {
  status: 'offline',
  session: () => null,
};
