// Audio in de ritcyclus (fase 7): starten bij Start, pauzeren/hervatten, stoppen, dempen, volgend nummer,
// en een rit zonder geluid (fallback). Met een nepcontext: geen browser nodig.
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

async function setup(audio: AudioEngine | undefined) {
  document.body.innerHTML = '';
  const root = document.createElement('div'); document.body.appendChild(root);
  const clock = new ManualClock(0);
  const sim = new SimulatorAdapter(() => clock.now()); await sim.connect();
  const db = await openDb(`audio-app-${++dbN}`);
  const p = await createProfile(db, { name: 'A', kg: 75, ftp: 200 }); await setActiveProfile(db, p.id);
  const app: App = createApp({ root, games: [freeRideModule], adapter: sim, clock, loopMs: null, db, audio, wakeLockApi: undefined });
  await waitUntil(() => !!document.querySelector('.game-list button'));
  return { app, clock, sim, db };
}

const btn = (t: string) => [...document.querySelectorAll('button')].find((b) => b.textContent === t) as HTMLButtonElement | undefined;

async function startRide(app: App, clock: ManualClock) {
  btn('FREE RIDE')!.click(); await waitUntil(() => !!btn('▶ Start'));
  btn('▶ Start')!.click();
  await waitUntil(() => app.session.state === 'countdown');   // de aftelling start na de (async) overgang
  clock.advance(6000); app.loopTick();
  await waitUntil(() => app.session.state === 'running');
}

describe('audio in de ritcyclus', () => {
  let app: App | null = null;
  let db: IDBDatabase | null = null;
  afterEach(() => { app?.shutdown(); db?.close(); app = null; db = null; });

  it('Start initialiseert de audio binnen het klik-gebaar en start de muziek', async () => {
    const ctx = fakeAudio();
    const audio = new AudioEngine({ createContext: () => ctx, rng: () => 0.5, setIntervalFn: () => 1, clearIntervalFn: () => {} });
    const s = await setup(audio); app = s.app; db = s.db;
    expect(audio.available).toBe(false);                  // nog niets gestart vóór de Start-knop
    await startRide(s.app, s.clock);
    expect(audio.available).toBe(true);
    expect(audio.isMusicPlaying).toBe(true);
  });

  it('pauzeren dempt de muziek, hervatten zet hem weer aan', async () => {
    const ctx = fakeAudio();
    const audio = new AudioEngine({ createContext: () => ctx, rng: () => 0.5, setIntervalFn: () => 1, clearIntervalFn: () => {} });
    const s = await setup(audio); app = s.app; db = s.db;
    await startRide(s.app, s.clock);
    btn('⏸ Pauze')!.click();
    expect(ctx.log.some((l) => l.startsWith('gain.target'))).toBe(true);
    const before = ctx.log.length;
    btn('▶ Hervat')!.click();
    expect(ctx.log.length).toBeGreaterThan(before);       // er is weer een gain-instelling
    expect(s.app.session.state).toBe('running');
  });

  it('beëindigen stopt de muziek (geen timer meer)', async () => {
    const ctx = fakeAudio();
    const audio = new AudioEngine({ createContext: () => ctx, rng: () => 0.5, setIntervalFn: () => 7, clearIntervalFn: () => {} });
    const s = await setup(audio); app = s.app; db = s.db;
    await startRide(s.app, s.clock);
    expect(audio.isMusicPlaying).toBe(true);
    btn('⏹ Stop')!.click(); await waitUntil(() => !!btn('JA, STOPPEN'));
    btn('JA, STOPPEN')!.click();
    await waitUntil(() => !audio.isMusicPlaying);          // de bevestiging wordt asynchroon verwerkt
    expect(audio.isMusicPlaying).toBe(false);
  });

  it('de mute-knop schakelt het geluid uit en weer aan', async () => {
    const ctx = fakeAudio();
    const audio = new AudioEngine({ createContext: () => ctx, rng: () => 0.5, setIntervalFn: () => 1, clearIntervalFn: () => {} });
    const s = await setup(audio); app = s.app; db = s.db;
    await startRide(s.app, s.clock);
    const mute = document.querySelector('.screen.game .mute') as HTMLButtonElement;
    mute.click();
    expect(audio.isMuted).toBe(true);
    expect(mute.textContent).toBe('🔇');
    mute.click();
    expect(audio.isMuted).toBe(false);
  });

  it('⏭ toont de naam van het volgende nummer in de radio', async () => {
    const ctx = fakeAudio();
    const audio = new AudioEngine({ createContext: () => ctx, rng: () => 0.5, setIntervalFn: () => 1, clearIntervalFn: () => {} });
    const s = await setup(audio); app = s.app; db = s.db;
    await startRide(s.app, s.clock);
    (document.querySelector('.screen.game .next') as HTMLButtonElement).click();
    const radio = document.querySelector('.screen.game .radio') as HTMLElement;
    expect(radio.hidden).toBe(false);
    expect(radio.textContent).toContain('📻');
  });

  it('zonder geluid (geen audio-context) werkt de rit gewoon door', async () => {
    const audio = new AudioEngine({ createContext: () => null });
    const s = await setup(audio); app = s.app; db = s.db;
    await startRide(s.app, s.clock);
    for (let i = 0; i < 5; i++) { s.sim.emit({ power: 180, cadence: 85 }); s.clock.advance(1000); s.app.loopTick(); }
    expect(s.app.session.state).toBe('running');
    expect(audio.available).toBe(false);
  });
});
