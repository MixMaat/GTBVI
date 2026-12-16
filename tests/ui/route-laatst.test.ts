// Sorteren op "laatst gereden" (Fase E) met echte ritgeschiedenis, en de combinatie zoeken + filter + sorteren.
import { describe, it, expect, afterEach } from 'vitest';
import { createApp, type App } from '../../src/app';
import { SimulatorAdapter } from '../../src/services/device/adapters/simulator';
import { ManualClock } from '../../src/core/clock';
import { openDb, Repo } from '../../src/services/storage/db';
import { createProfile, setActiveProfile, saveRide, type RideRecord } from '../../src/services/storage/rides';
import { freeRideModule } from '../../src/games/free-ride/game';
import { STANDAARD_ROUTE_DEFS } from '../../src/services/routes/standaard-routes';

let dbN = 0;
let app: App | null = null;
let db: IDBDatabase | null = null;
afterEach(() => { app?.shutdown(); db?.close(); app = null; db = null; });

async function waitUntil(cond: () => boolean, ms = 2500): Promise<void> {
  const t0 = Date.now();
  while (!cond()) { if (Date.now() - t0 > ms) throw new Error('waitUntil: time-out'); await new Promise((r) => setTimeout(r, 5)); }
}
const btn = (t: string) => [...document.querySelectorAll('button')].find((b) => b.textContent === t) as HTMLButtonElement | undefined;
const kaarten = () => [...document.querySelectorAll('.route-kaart')] as HTMLButtonElement[];
const namen = () => kaarten().map((k) => k.querySelector('b')?.textContent ?? '');
const zet = (sel: string, waarde: string) => {
  const e = document.querySelector(sel) as HTMLSelectElement | HTMLInputElement;
  e.value = waarde; e.dispatchEvent(new Event(e instanceof HTMLInputElement ? 'input' : 'change'));
};

async function setup(): Promise<{ pid: string }> {
  document.body.innerHTML = '';
  const root = document.createElement('div'); document.body.appendChild(root);
  const clock = new ManualClock(0);
  const sim = new SimulatorAdapter(() => clock.now()); await sim.connect();
  db = await openDb(`route-laatst-${++dbN}`);
  const p = await createProfile(db, { name: 'Laatst', kg: 75, ftp: 200 }); await setActiveProfile(db, p.id);
  app = createApp({ root, games: [freeRideModule], adapter: sim, clock, loopMs: null, db, wakeLockApi: undefined });
  await waitUntil(() => !!btn('ROUTE RIJDEN'));
  return { pid: p.id };
}
async function ritOp(pid: string, routeId: string, startedAt: number): Promise<void> {
  await saveRide(new Repo<RideRecord, string>(db!, 'rideHistory'), {
    sessionId: 'rit-' + routeId + '-' + startedAt, profileId: pid, title: 'Route',
    result: { gameId: 'route-ride', startedAt, durationS: 120, samples: [],
      metrics: [{ name: 'afstand', value: 3, unit: 'km' }] },
    completed: true, settings: {}, routeId,
  });
}
async function openPicker(): Promise<void> {
  btn('ROUTE RIJDEN')!.click();
  await waitUntil(() => !!btn('ALLEEN RIJDEN'));
  btn('ALLEEN RIJDEN')!.click();
  await waitUntil(() => kaarten().length > 0);
}

describe('sorteren op laatst gereden', () => {
  it('routes met een rit staan bovenaan, meest recent eerst; nooit gereden staat onderaan', async () => {
    const { pid } = await setup();
    const ocean = STANDAARD_ROUTE_DEFS.find((r) => r.name === 'Ocean Crest')!;
    const coral = STANDAARD_ROUTE_DEFS.find((r) => r.name === 'Coral Hills')!;
    await ritOp(pid, ocean.id, 1_000);
    await ritOp(pid, coral.id, 2_000);             // coral is later gereden
    await openPicker();
    await new Promise((r) => setTimeout(r, 30));
    zet('.route-sorteer', 'laatst');
    const lijst = namen();
    expect(lijst.slice(0, 2)).toEqual(['Coral Hills', 'Ocean Crest']);
    expect(lijst.slice(2).sort()).toEqual(['Chrome Wall', 'Vice Mountain']);
    expect((document.querySelector('.route-richting') as HTMLSelectElement).value).toBe('aflopend');
  });

  it('zonder ritgeschiedenis: geen verzonnen volgorde, routes blijven geldig weergegeven', async () => {
    await setup();
    await openPicker();
    await new Promise((r) => setTimeout(r, 30));
    zet('.route-sorteer', 'laatst');
    expect(namen().length).toBe(4);
  });

  it('andere rit-routes van een ander profiel tellen niet mee', async () => {
    const { pid } = await setup();
    const ocean = STANDAARD_ROUTE_DEFS.find((r) => r.name === 'Ocean Crest')!;
    await ritOp('ander-profiel', ocean.id, 5_000);
    await openPicker();
    await new Promise((r) => setTimeout(r, 30));
    zet('.route-sorteer', 'laatst');
    // geen rit van dit profiel: alle routes zijn nooit gereden, dus alfabetisch (vaste, eerlijke terugval)
    expect(namen()).toEqual(['Chrome Wall', 'Coral Hills', 'Ocean Crest', 'Vice Mountain']);
    expect(pid).toBeTruthy();
  });
});

describe('zoeken, filteren en sorteren samen', () => {
  it('zoek + type + naam (aflopend) geeft exact de verwachte routes in de juiste volgorde', async () => {
    await setup();
    await openPicker();
    zet('.route-zoek', 'o');
    zet('.route-type', 'standaard');
    zet('.route-sorteer', 'naam');
    zet('.route-richting', 'aflopend');
    const verwacht = STANDAARD_ROUTE_DEFS
      .filter((r) => r.name.toLowerCase().includes('o'))
      .map((r) => r.name)
      .sort((a, b) => b.toLowerCase().localeCompare(a.toLowerCase()));
    expect(namen()).toEqual(verwacht);
  });
});
