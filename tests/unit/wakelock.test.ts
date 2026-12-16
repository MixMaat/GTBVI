import { describe, it, expect } from 'vitest';
import { ScreenWakeLock, type WakeLockApi } from '../../src/services/wakelock/wakelock';

function fakeApi(opts: { fail?: boolean } = {}) {
  let requests = 0;
  let releases = 0;
  const api: WakeLockApi = {
    request: async () => {
      requests++;
      if (opts.fail) throw new Error('NotAllowedError');
      return { release: () => { releases++; } };
    },
  };
  return { api, counts: () => ({ requests, releases }) };
}

describe('Screen Wake Lock – aanvragen, vrijgeven en fallback', () => {
  it('ondersteuning: aanvragen geeft held en releaset weer', async () => {
    const f = fakeApi();
    const w = new ScreenWakeLock(f.api);
    expect(w.supported).toBe(true);
    expect(await w.acquire()).toBe('held');
    expect(w.held).toBe(true);
    await w.release();
    expect(w.held).toBe(false);
    expect(f.counts().releases).toBe(1);
  });

  it('dubbel aanvragen vraagt maar één lock aan', async () => {
    const f = fakeApi();
    const w = new ScreenWakeLock(f.api);
    await w.acquire();
    await w.acquire();
    expect(f.counts().requests).toBe(1);
  });

  it('opnieuw aanvragen na vrijgeven (bij hervatten) werkt weer', async () => {
    const f = fakeApi();
    const w = new ScreenWakeLock(f.api);
    await w.acquire(); await w.release(); await w.acquire();
    expect(f.counts().requests).toBe(2);
    expect(w.held).toBe(true);
  });

  it('fallback: geen Wake Lock in de browser geeft unsupported, zonder fout', async () => {
    const w = new ScreenWakeLock(undefined);
    expect(w.supported).toBe(false);
    expect(await w.acquire()).toBe('unsupported');
    await expect(w.release()).resolves.toBeUndefined();
    expect(w.held).toBe(false);
  });

  it('fallback: geweigerde aanvraag geeft failed, de rit blijft gewoon doorgaan', async () => {
    const w = new ScreenWakeLock(fakeApi({ fail: true }).api);
    expect(await w.acquire()).toBe('failed');
    expect(w.held).toBe(false);
  });

  it('release zonder aanvraag is veilig (geen uitzondering)', async () => {
    const w = new ScreenWakeLock(fakeApi().api);
    await expect(w.release()).resolves.toBeUndefined();
  });

  it('de gebruiker wordt maar één keer gemeld dat er geen Wake Lock is', () => {
    const w = new ScreenWakeLock(undefined);
    expect(w.takeUnsupportedNotice()).toBe(true);
    expect(w.takeUnsupportedNotice()).toBe(false);
  });
});
