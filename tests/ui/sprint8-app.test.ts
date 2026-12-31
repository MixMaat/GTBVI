// Sprint 8 in de app: start met START, afbreken op de achtergrond slaat niets op, zichtbaar in de registry.
import { describe, it, expect, afterEach } from 'vitest';
import { createApp, type App } from '../../src/app';
import { SimulatorAdapter } from '../../src/services/device/adapters/simulator';
import { ManualClock } from '../../src/core/clock';
import { openDb, Repo } from '../../src/services/storage/db';
import { createProfile, setActiveProfile, type RideRecord } from '../../src/services/storage/rides';
import ftpTest from '../../src/games/ftp-test/game';
import sprint8 from '../../src/games/sprint8/game';
import { freeRideModule } from '../../src/games/free-ride/game';

let dbN = 0;
let app: App | null = null;
let db: IDBDatabase | null = null;
afterEach(() => { app?.shutdown(); db?.close(); app = null; db = null; delete (document as unknown as { visibilityState?: string }).visibilityState; });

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
  db = await openDb(`sprint8-app-${++dbN}`);
  const p = await createProfile(db, { name: 'S', kg: 75, ftp: 200 }); await setActiveProfile(db, p.id);
  app = createApp({ root, games: [freeRideModule, ftpTest, sprint8], adapter: sim, clock, loopMs: null, db, wakeLockApi: undefined });
  await waitUntil(() => !!btn('ROUTE RIJDEN'));
  return { clock, sim };
}
function zetZichtbaarheid(v: 'hidden' | 'visible'): void {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v });
  document.dispatchEvent(new Event('visibilitychange'));
}

describe('Sprint 8 in de app', () => {
  it('staat in het spelmenu en opent het v1-startscherm met START', async () => {
    await setup();
    expect(btn('SPRINT 8')).toBeDefined();
    btn('SPRINT 8')!.click();
  await waitUntil(() => !!btn('ALLEEN SPELEN'));
  expect([...document.querySelectorAll<HTMLButtonElement>('.gtb-environment-tile')].map(b=>b.dataset.environment)).toEqual(['vice-city','ocean-drive','suburbia','eindhoven','philips-stadion','holland','alkmaar','az-stadion','italy','france','colosseum','roubaix','rotterdam','de-kuip']);
  expect(document.querySelector<HTMLImageElement>('[data-environment="eindhoven"] img')?.src).toContain('eindhoven-psv-preview.webp');
  expect(document.querySelector<HTMLImageElement>('[data-environment="philips-stadion"] img')?.src).toContain('philips-stadion-preview.webp');
  btn('ALLEEN SPELEN')!.click();
    await waitUntil(() => !!document.querySelector('.sprint8-view'));
    expect(btn('▶ START')).toBeDefined();
    expect(document.querySelector<HTMLButtonElement>('.s8-setup-back')?.textContent).toBe('← Terug');
    expect(document.querySelector<HTMLButtonElement>('.rv-navknoppen .pause-toggle')?.hidden).toBe(true);
    expect(document.querySelector('.s8-kaart')?.textContent).toContain('Welkom in Vice City');
  });

  it('start met START en loopt door tot running; achtergrond breekt af zonder opslag', async () => {
    const { clock, sim } = await setup();
    btn('SPRINT 8')!.click();
  await waitUntil(() => !!btn('ALLEEN SPELEN'));
  btn('ALLEEN SPELEN')!.click();
    await waitUntil(() => !!btn('▶ START'));
    btn('▶ START')!.click();
    await waitUntil(() => app!.session.state === 'countdown');
    clock.advance(6000); app!.loopTick();
    await waitUntil(() => app!.session.state === 'running');
    sim.emit({ power: 100, cadence: 90 });
    zetZichtbaarheid('hidden');
    expect(app!.session.state).toBe('closed');
    await new Promise((r) => setTimeout(r, 50));
    expect((await new Repo<RideRecord, string>(db!, 'rideHistory').all()).length).toBe(0);
    expect(document.querySelector('.celebrate')).toBeNull();
  });

  it('geen pauzeknop in Sprint 8', async () => {
    await setup();
    btn('SPRINT 8')!.click();
  await waitUntil(() => !!btn('ALLEEN SPELEN'));
  btn('ALLEEN SPELEN')!.click();
    await waitUntil(() => !!btn('▶ START'));
    btn('▶ START')!.click();
    await waitUntil(() => app!.session.state === 'countdown');
    expect(document.querySelector<HTMLButtonElement>('.screen.game .pause-toggle')?.hidden).toBe(true);
  });
});
