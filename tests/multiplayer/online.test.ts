import { describe, it, expect, vi } from 'vitest';
import { SupabaseLobby } from '../../src/services/multiplayer/online';
describe('online lobby transport', () => {
  it('uses authenticated versioned RPC', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({room:null,now:123})));
    const lobby = new SupabaseLobby({url:'https://example.com',publicKey:'public',accessToken:async()=> 'token',game:'sprint8',fetcher,onWatchError:()=>{}});
    expect(await lobby.request('ACD234',{type:'leave'})).toEqual({room:null,now:123});
    const [url,init] = fetcher.mock.calls[0]!;
    expect(String(url)).toBe('https://example.com/rest/v1/rpc/gtb_lobby_v1');
    expect(init?.headers).toMatchObject({Authorization:'Bearer token',apikey:'public'});
    expect(JSON.parse(String(init?.body))).toEqual({p_version:1,p_code:'ACD234',p_game:'sprint8',p_command:{type:'leave'}});
  });
  it('reports server errors', async () => {
    const lobby = new SupabaseLobby({url:'https://example.com',publicKey:'public',accessToken:async()=> 'token',game:'vluchten',fetcher:async()=>new Response(JSON.stringify({room:null,now:123,error:'Kamer niet gevonden.'})),onWatchError:()=>{}});
    await expect(lobby.request('ACD234',{type:'join',name:'A',ftp:200})).rejects.toThrow('Kamer niet gevonden.');
  });
});
