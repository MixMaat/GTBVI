// Politiesirene in de ritcyclus: HUD-doorgifte, verbergen van "_"-velden, en stilte bij pauze en stop.
import { describe, it, expect, afterEach } from 'vitest';
import { createApp, type App } from '../../src/app';
import { SimulatorAdapter } from '../../src/services/device/adapters/simulator';
import { ManualClock } from '../../src/core/clock';
import { openDb } from '../../src/services/storage/db';
import { createProfile, setActiveProfile } from '../../src/services/storage/rides';
import { freeRideModule } from '../../src/games/free-ride/game';
import { AudioEngine } from '../../src/services/audio/engine';
import { fakeAudio } from './fake-audio';

let dbN = 0;
async function waitUntil(cond: () => boolean, timeoutMs = 2000): Promise<void> {
  const t0 = Date.now();
  while (!cond()) { if (Date.now() - t0 > timeoutMs) throw new Error('waitUntil: time-out'); await new Promise((r) => setTimeout(r, 5)); }
}
const btn = (t: string) => [...document.querySelectorAll('button')].find((b) => b.textContent === t) as HTMLButtonElement | undefined;

describe('politiesirene in de app', () => {
  let app: App | null = null;
  let db: IDBDatabase | null = null;
  afterEach(() => { app?.shutdown(); db?.close(); app = null; db = null; });

  async function ride() {
    document.body.innerHTML = '';
    const root = document.createElement('div'); document.body.appendChild(root);
    const clock = new ManualClock(0);
    const sim = new SimulatorAdapter(() => clock.now()); await sim.connect();
    db = await openDb(`police-app-${++dbN}`);
    const p = await createProfile(db, { name: 'P', kg: 75, ftp: 200 }); await setActiveProfile(db, p.id);
    const ctx = fakeAudio();
    const audio = new AudioEngine({ createContext: () => ctx, rng: () => 0.5, setIntervalFn: () => 1, clearIntervalFn: () => {} });
    app = createApp({ root, games: [freeRideModule], adapter: sim, clock, loopMs: null, db, audio, wakeLockApi: undefined });
    await waitUntil(() => !!document.querySelector('.game-list button'));
    btn('FREE RIDE')!.click(); await waitUntil(() => !!btn('▶ Start'));
    btn('▶ Start')!.click();
    await waitUntil(() => app!.session.state === 'countdown');
    clock.advance(3000); app.loopTick();
    await waitUntil(() => app!.session.state === 'running');
    return { app, clock, sim, ctx, audio };
  }

  it('_polNear wordt in de HUD-data doorgegeven, maar als tegel NIET getoond', async () => {
    const { app: a } = await ride();
    expect(a.session.hud()!.fields.some((f) => f.key === '_polNear')).toBe(true);
    const tiles = [...document.querySelectorAll('.hud .tile .lbl')].map((t) => t.textContent ?? '');
    expect(tiles.some((t) => t.includes('_') || t.includes('POLNEAR'))).toBe(false);
    expect(tiles.length).toBeGreaterThanOrEqual(7);
  });

  it('pauzeren maakt de sirene stil (master-gain op 0), hervatten zet hem weer aan', async () => {
    const { ctx, audio } = await ride();
    btn('⏸ Pauze')!.click();
    expect(ctx.gainParams[0]!.value).toBe(0);
    btn('▶ Hervat')!.click();
    expect(ctx.gainParams[0]!.value).toBeGreaterThan(0);
    expect(audio.isMuted).toBe(false);
  });

  it('beëindigen stopt de sirene: niveau 0 en gain 0', async () => {
    const { app: a, ctx, audio } = await ride();
    btn('⏹ Stop')!.click(); await waitUntil(() => !!btn('JA, STOPPEN'));
    btn('JA, STOPPEN')!.click();
    await waitUntil(() => !audio.isMusicPlaying);
    expect(audio.sirenLevelNow).toBe(0);
    expect(ctx.gainParams[1]!.value).toBe(0);
    expect(a.session.isActive).toBe(false);
  });
});
