// Versioned multiplayer-only contract. No dependency from offline games.
export const MULTIPLAYER_PROTOCOL = 1 as const;
export type MatchGame = 'sprint8' | 'vluchten' | 'route';
export type MatchEvent =
  | { type: 'telemetry'; sequence: number; elapsedMs: number; power: number; cadence: number | null }
  | { type: 'chat'; text: string }
  | { type: 'rematch'; ready: boolean }
  | { type: 'withdraw' };
export interface MatchEnvelope {
  version: typeof MULTIPLAYER_PROTOCOL;
  matchId: string;
  event: MatchEvent;
}
export function validChat(text: string): boolean {
  return typeof text === 'string' && text.trim().length > 0 && Array.from(text).length <= 60;
}
