// MP-03: one anonymous identity for the lifetime of an online lobby instance.
// Tokens remain in memory. An invalid refresh must never create a new identity.
interface IdentitySession {
  access_token: string;
  refresh_token: string;
  user: { id: string };
  expires_in: number;
}
export interface IdentityOptions {
  url: string;
  publicKey: string;
  fetcher?: typeof fetch;
  now?: () => number;
}
export class OnlineIdentity {
  private session: IdentitySession | undefined;
  private pending: Promise<IdentitySession> | undefined;
  private expires = 0;
  private retryAfter = 0;
  private terminal = false;
  constructor(private readonly options: IdentityOptions) {}
  private now(): number { return (this.options.now ?? Date.now)(); }
  private async renew(previous: IdentitySession | undefined): Promise<IdentitySession> {
    const o = this.options;
    if (!o.url || !o.publicKey || new URL(o.url).protocol !== 'https:') throw Error('Online lobby niet geconfigureerd.');
    const started = this.now();
    const endpoint = previous ? '/auth/v1/token?grant_type=refresh_token' : '/auth/v1/signup';
    const response = await (o.fetcher ?? fetch)(new URL(endpoint, o.url), {
      method: 'POST', headers: { apikey: o.publicKey, 'Content-Type': 'application/json' },
      body: JSON.stringify(previous ? { refresh_token: previous.refresh_token } : { data: {} }),
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) {
      if (previous && [400, 401, 403].includes(response.status)) this.terminal = true;
      throw Error(previous ? `Online sessie vernieuwen mislukt (${response.status}).` : `Anonieme aanmelding mislukt (${response.status}).`);
    }
    const next = await response.json() as IdentitySession;
    if (!next || typeof next.access_token !== 'string' || !next.access_token ||
        typeof next.refresh_token !== 'string' || !next.refresh_token ||
        typeof next.user?.id !== 'string' || !next.user.id ||
        !Number.isFinite(next.expires_in) || next.expires_in <= 0) {
      throw Error('Ongeldig antwoord op online aanmelding.');
    }
    if (previous && next.user.id !== previous.user.id) {
      this.terminal = true;
      throw Error('Online spelersidentiteit gewijzigd. Verlaat de wedstrijd.');
    }
    this.session = next;
    const lifetime = next.expires_in * 1000;
    this.expires = started + lifetime - Math.min(10000, lifetime / 2);
    this.retryAfter = 0;
    return next;
  }
  private ensureSession(): Promise<IdentitySession> {
    if (this.terminal) return Promise.reject(Error('Online sessie niet herstelbaar. Verlaat de wedstrijd.'));
    if (this.pending) return this.pending;
    if (this.session && this.now() < this.expires) return Promise.resolve(this.session);
    if (this.now() < this.retryAfter) return Promise.reject(Error('Online verbinding wordt hersteld.'));
    this.pending = this.renew(this.session).catch((error: unknown) => {
      // Do not hammer auth during an outage. A later normal poll can try again.
      this.retryAfter = this.now() + 1500;
      throw error;
    }).finally(() => { this.pending = undefined; });
    return this.pending;
  }
  async accessToken(): Promise<string> { return (await this.ensureSession()).access_token; }
  async identify(): Promise<string> { return (await this.ensureSession()).user.id; }
  // Invalidate only the token that was rejected. An old 401 cannot invalidate
  // a newer session. Never replay a mutation or a gameplay sample automatically.
  readonly fetchRpc: typeof fetch = async (input, init) => {
    const token = new Headers(init?.headers).get('Authorization');
    const response = await (this.options.fetcher ?? fetch)(input, init);
    if (response.status === 401 && this.session && token === `Bearer ${this.session.access_token}`) this.expires = 0;
    return response;
  };
}
