import { describe, expect, it, vi } from 'vitest';
import { SupabaseLobby } from '../../src/services/multiplayer/supabase';
import { validChat } from '../../src/services/multiplayer/protocol';
import { prijzen, PRIJZEN } from '../../src/games/sprint8/geld';

describe('multiplayer foundation', () => {
  it('initialiseert geen netwerkverbinding en gebruikt een spelers-token bij RPC', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({ room: null, now: 123 })));
    const lobby = new SupabaseLobby({ url: 'https://example.test', publicKey: 'public', accessToken: async () => 'player', game: 'sprint8', fetcher, onWatchError: () => {} });
    expect(fetcher).not.toHaveBeenCalled();
    await expect(lobby.request('ABC123', { type: 'join', name: 'A', ftp: 200 })).resolves.toEqual({ room: null, now: 123 });
    expect(fetcher.mock.calls[0]?.[1]?.headers).toMatchObject({ Authorization: 'Bearer player' });
    await expect(lobby.request('bad', { type: 'leave' })).rejects.toThrow();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it('chatgrens en bestaande geldverdeling', () => {
    expect(validChat('')).toBe(false); expect(validChat('a'.repeat(61))).toBe(false); expect(validChat('🔥'.repeat(60))).toBe(true);
    expect(PRIJZEN.reduce((a: number,b) => a+b,0)).toBe(14200);
    expect(prijzen(1,100,90)).toMatchObject({ score: 1000, tegen: 400 });
    expect(prijzen(1,100,100)).toMatchObject({ score: 800, tegen: 800 });
  });
});
