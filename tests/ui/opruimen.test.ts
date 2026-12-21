// Opruimcontract (per spel): na het verlaten van een spel is er niets van dat spel achtergebleven.
// Getest voor Free Ride en ROUTE RIJDEN, met een nepgeluid zodat we zien of het geluid stopt.
import { describe, it, expect, afterEach } from 'vitest';
import { createApp, type App } from '../../src/app';
import { SimulatorAdapter } from '../../src/services/device/adapters/simulator';
import { ManualClock } from '../../src/core/clock';
import { openDb } from '../../src/services/storage/db';
import { createProfile, setActiveProfile } from '../../src/services/storage/rides';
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
const btn = (t: string) => [...document.querySelectorAll('button')].find((b) => b.textContent === t) as HTMLButtonElement | undefined;

async function setup() {
  document.body.innerHTML = '';
  const root = document.createElement('div'); document.body.appendChild(root);
  const clock = new ManualClock(0);
  const sim = new SimulatorAdapter(() => clock.now()); await sim.connect();
  db = await openDb(`opruim-${++dbN}`);
  const p = await createProfile(db, { name: 'O', kg: 75, ftp: 200 }); await setActiveProfile(db, p.id);
  const ctx = fakeAudio();
  const audio = new AudioEngine({ createContext: () => ctx, rng: () => 0.5, setIntervalFn: () => 1, clearIntervalFn: () => {} });
  app = createApp({ root, games: [freeRideModule], adapter: sim, clock, loopMs: null, db, audio, wakeLockApi: undefined });
  await waitUntil(() => !!btn('ROUTE RIJDEN'));
  return { clock, sim, audio };
}

/** Na het verlaten: geen spelschermen meer, en niets zichtbaars van het spel. */
function geenResten(audio: AudioEngine): void {
  expect(document.querySelector('.screen.game')).toBeNull();
  expect(document.querySelector('[data-spel]')).toBeNull();
  expect(document.querySelector('.route-ride-view')).toBeNull();
  expect(document.querySelector('.hud')).toBeNull();
  // alleen het startscherm mag nog in de DOM staan, en dat moet zichtbaar zijn
  const schermen = [...document.querySelectorAll('.screen')] as HTMLElement[];
  expect(schermen.filter((e) => !e.hidden).length).toBe(1);
  expect(audio.isMusicPlaying).toBe(false);
  expect(audio.sirenLevelNow).toBe(0);
}

async function startEnVerlaat(clock: ManualClock, sim: SimulatorAdapter, audio: AudioEngine, start: () => void | Promise<void>): Promise<void> {
  await start();
  await waitUntil(() => app!.session.state === 'countdown');
  clock.advance(6000); app!.loopTick();
  await waitUntil(() => app!.session.state === 'running');
  for (let i = 0; i < 3; i++) { sim.emit({ power: 180, cadence: 85 }); clock.advance(1000); app!.loopTick(); }
  expect(audio.isMusicPlaying).toBe(true);
  // Afbreken via de zichtbare spelknop.
  btn('✖ Afbreken')!.click();
  await waitUntil(() => !!btn('JA, AFBREKEN'));
  btn('JA, AFBREKEN')!.click();
  await waitUntil(() => !app!.session.isActive);
  app!.loopTick();
  await waitUntil(() => !document.querySelector('.screen.game'));
  await new Promise((r) => setTimeout(r, 80));
  btn('NAAR HOOFDMENU')?.click();
  await new Promise((r) => setTimeout(r, 30));
}

describe('opruimcontract per spel', () => {
  it('Free Ride: na verlaten is er niets van het spel achtergebleven (geen scherm, geen geluid)', async () => {
    const { clock, sim, audio } = await setup();
    // Free Ride opent eerst het instellingenscherm; daar start je met ▶ Start
    await startEnVerlaat(clock, sim, audio, async () => {
      btn('FREE RIDE')!.click();
      await waitUntil(() => !!btn('▶ Start'));
      btn('▶ Start')!.click();
    });
    geenResten(audio);
  });

  it('ROUTE RIJDEN: na verlaten zijn het ritbeeld, de minimap en het geluid opgeruimd', async () => {
    const { clock, sim, audio } = await setup();
    btn('ROUTE RIJDEN')!.click();
    await waitUntil(() => !!btn('ALLEEN RIJDEN'));
    btn('ALLEEN RIJDEN')!.click();
    await waitUntil(() => document.querySelectorAll('.route-kaart').length > 0);
    (document.querySelectorAll('.route-kaart')[0] as HTMLButtonElement).click();
    await waitUntil(() => !!btn('RIJD DEZE ROUTE'));
    await startEnVerlaat(clock, sim, audio, () => btn('RIJD DEZE ROUTE')!.click());
    geenResten(audio);
  });
});
