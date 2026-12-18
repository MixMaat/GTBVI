// ROUTE RIJDEN – integratie in de app (Fase C): ritstart vanuit het routedetail, het beeld, en de opslag met route-ID.
import { describe, it, expect, afterEach } from 'vitest';
import { createApp, type App } from '../../src/app';
import { SimulatorAdapter } from '../../src/services/device/adapters/simulator';
import { ManualClock } from '../../src/core/clock';
import { openDb, Repo } from '../../src/services/storage/db';
import { createProfile, setActiveProfile, type RideRecord } from '../../src/services/storage/rides';
import { freeRideModule } from '../../src/games/free-ride/game';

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
  db = await openDb(`route-ride-${++dbN}`);
  const p = await createProfile(db, { name: 'Rijder', kg: 75, ftp: 200 }); await setActiveProfile(db, p.id);
  app = createApp({ root, games: [freeRideModule], adapter: sim, clock, loopMs: null, db, wakeLockApi: undefined });
  await waitUntil(() => !!btn('ROUTE RIJDEN'));
  return { clock, sim };
}

describe('ROUTE RIJDEN – ritstart en beeld', () => {
  it('ritstart vanuit het routedetail: countdown, daarna lopend, met het routebeeld', async () => {
    const { clock } = await setup();
    btn('ROUTE RIJDEN')!.click();
    await waitUntil(() => !!btn('ALLEEN RIJDEN'));
    btn('ALLEEN RIJDEN')!.click();
    await waitUntil(() => [...document.querySelectorAll('.route-kaart')].length > 0);
    ([...document.querySelectorAll('.route-kaart')] as HTMLButtonElement[])[0]!.click();
    await waitUntil(() => !!btn('RIJD DEZE ROUTE'));
    btn('RIJD DEZE ROUTE')!.click();
    await waitUntil(() => app!.session.state === 'countdown');
    clock.advance(6000); app!.loopTick();
    await waitUntil(() => app!.session.state === 'running');
    expect(document.querySelector('.route-ride-view')).not.toBeNull();
    expect(app!.session.hud()!.fields.some((f) => f.key === '_x')).toBe(true);
  });

  it('de startknop van het routedetail is actief', async () => {
    await setup();
    btn('ROUTE RIJDEN')!.click();
    await waitUntil(() => !!btn('ALLEEN RIJDEN'));
    btn('ALLEEN RIJDEN')!.click();
    await waitUntil(() => [...document.querySelectorAll('.route-kaart')].length > 0);
    ([...document.querySelectorAll('.route-kaart')] as HTMLButtonElement[])[0]!.click();
    await waitUntil(() => !!btn('RIJD DEZE ROUTE'));
    expect(btn('RIJD DEZE ROUTE')!.disabled).toBe(false);
  });
});

describe('ROUTE RIJDEN – opslag met route-ID', () => {
  it('een route-rit die je afbreekt, wordt opgeslagen met de route-ID en gameId route-ride', async () => {
    const { clock, sim } = await setup();
    btn('ROUTE RIJDEN')!.click();
    await waitUntil(() => !!btn('ALLEEN RIJDEN'));
    btn('ALLEEN RIJDEN')!.click();
    await waitUntil(() => [...document.querySelectorAll('.route-kaart')].length > 0);
    ([...document.querySelectorAll('.route-kaart')] as HTMLButtonElement[])[0]!.click();
    await waitUntil(() => !!btn('RIJD DEZE ROUTE'));
    btn('RIJD DEZE ROUTE')!.click();
    await waitUntil(() => app!.session.state === 'countdown');
    clock.advance(6000); app!.loopTick();
    await waitUntil(() => app!.session.state === 'running');
    for (let i = 0; i < 30; i++) { sim.emit({ power: 180, cadence: 85 }); clock.advance(1000); app!.loopTick(); }
    btn('✖ Afbreken')!.click();
    await waitUntil(() => !!btn('JA, AFBREKEN'));
    btn('JA, AFBREKEN')!.click();
    const rides = new Repo<RideRecord, string>(db!, 'rideHistory');
    let all: RideRecord[] = [];
    for (let i = 0; i < 200; i++) { all = await rides.all(); if (all.length > 0) break; await new Promise((r) => setTimeout(r, 10)); }
    expect(all.length).toBe(1);
    expect(all[0]!.gameId).toBe('route-ride');
    expect(all[0]!.routeId).toBeTruthy();
    expect(all[0]!.status).toBe('afgebroken');
  });

  it('Free Ride blijft werken zonder route (geen route-ID bij Free Ride-ritten)', async () => {
    const { clock, sim } = await setup();
    btn('FREE RIDE')!.click();
    await waitUntil(() => !!btn('▶ Start'));
    btn('▶ Start')!.click();
    await waitUntil(() => app!.session.state === 'countdown');
    clock.advance(6000); app!.loopTick();
    await waitUntil(() => app!.session.state === 'running');
    for (let i = 0; i < 30; i++) { sim.emit({ power: 180, cadence: 85 }); clock.advance(1000); app!.loopTick(); }
    btn('⏹ Stop')!.click();
    await waitUntil(() => !!btn('JA, STOPPEN'));
    btn('JA, STOPPEN')!.click();
    const rides = new Repo<RideRecord, string>(db!, 'rideHistory');
    let all: RideRecord[] = [];
    for (let i = 0; i < 200; i++) { all = await rides.all(); if (all.length > 0) break; await new Promise((r) => setTimeout(r, 10)); }
    expect(all[0]!.gameId).toBe('free-ride');
    expect(all[0]!.routeId).toBeUndefined();
  });
});
