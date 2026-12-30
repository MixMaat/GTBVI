// FTP-test afrondingsronde: trainermelding bij starten, voltooiing met celebratie en geluid, afbreken slaat niets op.
import { describe, it, expect, afterEach, vi } from 'vitest';
import { createApp, type App } from '../../src/app';
import { SimulatorAdapter } from '../../src/services/device/adapters/simulator';
import { ManualClock } from '../../src/core/clock';
import { openDb, Repo } from '../../src/services/storage/db';
import { createProfile, setActiveProfile, type RideRecord } from '../../src/services/storage/rides';
import ftpTest from '../../src/games/ftp-test/game';
import { freeRideModule } from '../../src/games/free-ride/game';
import { AudioEngine } from '../../src/services/audio/engine';
import { fakeAudio } from '../audio/fake-audio';

let dbN = 0;
let app: App | null = null;
let db: IDBDatabase | null = null;
afterEach(() => { app?.shutdown(); db?.close(); app = null; db = null; });

async function waitUntil(cond: () => boolean, ms = 2500): Promise<void> {
  const t0 = Date.now();
  while (!cond()) { if (Date.now() - t0 > ms) throw new Error('waitUntil: time-out'); await new Promise((r) => setTimeout(r, 5)); }
}
const btn = (t: string) => [...document.querySelectorAll('button')].find((b) => b.textContent === t && !b.closest('[hidden]')) as HTMLButtonElement | undefined;

async function setup(opts: { ftms?: boolean; geluid?: AudioEngine } = {}) {
  document.body.innerHTML = '';
  const root = document.createElement('div'); document.body.appendChild(root);
  const clock = new ManualClock(0);
  const sim = new SimulatorAdapter(() => clock.now());
  if (opts.ftms) Object.defineProperty(sim, 'kind', { value: 'ftms' });   // echte trainer, niet verbonden
  else await sim.connect();
  db = await openDb(`ftp-afr-${++dbN}`);
  const p = await createProfile(db, { name: 'F', kg: 75, ftp: 200 }); await setActiveProfile(db, p.id);
  app = createApp({ root, games: [freeRideModule, ftpTest], adapter: sim, clock, loopMs: null, db, wakeLockApi: undefined, audio: opts.geluid });
  await waitUntil(() => !!btn('ROUTE RIJDEN'));
  return { clock, sim };
}

async function naarRunning(clock: ManualClock, sim: SimulatorAdapter): Promise<void> {
  document.querySelector<HTMLButtonElement>('button[data-game-id="ftp-test"]')!.click();
  await waitUntil(() => !!btn('▶ Start') || app!.session.state === 'countdown');
  if (btn('▶ Start')) btn('▶ Start')!.click();
  await waitUntil(() => app!.session.state === 'countdown');
  clock.advance(6000); app!.loopTick();
  await waitUntil(() => app!.session.state === 'running');
  sim.emit({ power: 150, cadence: 90 });
}

describe('v1-startscherm van de FTP-test', () => {
  it('toont uitleg, warming-up 5:00 zonder Start-knop zonder extra poster', async () => {
    await setup();
    document.querySelector<HTMLButtonElement>('button[data-game-id="ftp-test"]')!.click();
    await waitUntil(() => !!btn('▶ Start'));
    btn('▶ Start')!.click();
    await waitUntil(() => app!.session.state === 'countdown' && !!document.querySelector('.ftp-view') && !btn('▶ Start'));
    expect(document.querySelector('.ftp-poster')).toBeNull();
    expect(document.querySelector('.ftp-sub')?.textContent).toContain('elke minuut met 20 W');
    expect(document.querySelector('.ftp-timer')?.textContent).toBe('5:00');
    expect(btn('▶ Start')).toBeUndefined();
    expect(btn('TEGEN ELKAAR')).toBeUndefined();
  });
});

describe('trainermelding bij starten zonder trainer', () => {
  it('geeft een duidelijke melding en start niet', async () => {
    await setup({ ftms: true });
    document.querySelector<HTMLButtonElement>('button[data-game-id="ftp-test"]')!.click();
    await waitUntil(() => !!btn('▶ Start'));
    btn('▶ Start')!.click();
    await waitUntil(() => document.body.textContent!.includes('Verbind eerst je trainer'));
    expect(app!.session.state).not.toBe('countdown');
    expect(app!.session.state).not.toBe('running');
  });
});

describe('voltooiing: celebratie en geluid', () => {
  it('voltooide FTP-test: celebratie, SFX.escape en de FTP-waarde in het eindscherm', async () => {
    const ctx = fakeAudio();
    const geluid = new AudioEngine({ createContext: () => ctx, rng: () => 0.5, setIntervalFn: () => 1, clearIntervalFn: () => {} });
    const { clock, sim } = await setup({ geluid });
    await naarRunning(clock, sim);
    // De app ververst de simulator zelf elke 500 ms. Laat ook die metingen
    // de gekozen testinspanning leveren, in plaats van de standaard 0 W.
    let power = 100;
    const emit = sim.emit.bind(sim);
    const sensorSpy = vi.spyOn(sim, 'emit').mockImplementation(() => emit({ power, cadence: 90 }));
    const advance = (seconds: number) => {
      for (let i = 0; i < seconds * 2; i++) { clock.advance(500); app!.loopTick(); }
    };
    try {
      advance(360); // 5 min warming-up + volledige stap van 100 W
      power = 0;
      advance(15);  // 5 s gewenning + 10 s onvoldoende vermogen
      const result=document.querySelector<HTMLButtonElement>('[data-action="bekijk-resultaat"]')!;
      expect(result.hidden).toBe(true);
      advance(185); // BUSTED en volledige cooling-down
      expect(app!.session.state).toBe('running');
      expect(result.hidden).toBe(false);
      result.click();
    } finally { sensorSpy.mockRestore(); }
    await waitUntil(() => !!document.querySelector('.celebrate'));
    expect(document.querySelector('.celebrate-banner')?.textContent).toBe('FTP-TEST VOLTOOID!');
    const rides = await new Repo<RideRecord, string>(db!, 'rideHistory').all();
    expect(rides.some((r) => r.gameId === 'ftp-test')).toBe(true);
    expect(document.querySelector('.ftp-res-waarde')?.textContent).toBe('75 W');
  });
});

describe('Stop bewaart een onvoltooide rit zonder FTP-resultaat', () => {
  it('afbreken na de start: geen FTP-record, geen celebratie', async () => {
    const { clock, sim } = await setup();
    await naarRunning(clock, sim);
    for (let i = 0; i < 70; i++) { sim.emit({ power: 150, cadence: 90 }); clock.advance(1000); app!.loopTick(); }
    [...document.querySelectorAll('button')].find((b) => b.textContent === 'Stop')!.click();
    await waitUntil(() => app!.session.state === 'closed');
    await new Promise((r) => setTimeout(r, 50));
    const partial = await new Repo<RideRecord, string>(db!, 'rideHistory').all();
    expect(partial.length).toBe(1);
    expect(partial[0]!.status).toBe('afgebroken');
    expect(partial[0]!.metrics.some(m => m.name === 'FTP')).toBe(false);
    expect(document.querySelector('.gtb-result-card')).not.toBeNull();
    expect(document.querySelector('.celebrate')).toBeNull();
  });
});
