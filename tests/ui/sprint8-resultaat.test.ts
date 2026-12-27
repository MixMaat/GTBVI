// Sprint 8 resultaat in de app: volledige run toont de resultaatkaart; Stop levert een deelbaar eindscherm zonder officiele score of viering.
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
afterEach(() => { app?.shutdown(); db?.close(); app = null; db = null; });

async function waitUntil(cond: () => boolean, ms = 8000): Promise<void> {
  const t0 = Date.now();
  while (!cond()) { if (Date.now() - t0 > ms) throw new Error('waitUntil: time-out'); await new Promise((r) => setTimeout(r, 5)); }
}
const btn = (t: string) => [...document.querySelectorAll('button')].find((b) => b.textContent === t) as HTMLButtonElement | undefined;

async function setup(power = 500) {
  document.body.innerHTML = '';
  const root = document.createElement('div'); document.body.appendChild(root);
  const clock = new ManualClock(0);
  const sim = new SimulatorAdapter(() => clock.now());
  db = await openDb(`sprint8-res-${++dbN}`);
  const p = await createProfile(db, { name: 'S', kg: 75, ftp: 200 }); await setActiveProfile(db, p.id);
  app = createApp({ root, games: [freeRideModule, ftpTest, sprint8], adapter: sim, clock, loopMs: null, db, wakeLockApi: undefined });
  await (app.device as unknown as { connect: () => Promise<void> }).connect();   // de app verbindt zelf (zoals in de echte app)
  await waitUntil(() => !!btn('ROUTE RIJDEN'));
  // simulator: instelbaar vermogen, 100 rpm via de schuifregelaars (de app neemt die waarden over)
  const schuiven = document.querySelectorAll<HTMLInputElement>('.sim input[type=range]');
  schuiven[0]!.value = String(power); schuiven[0]!.dispatchEvent(new Event('input'));
  schuiven[1]!.value = '100'; schuiven[1]!.dispatchEvent(new Event('input'));
  return clock;
}
async function start(clock: ManualClock): Promise<void> {
  btn('SPRINT 8')!.click();
  await waitUntil(() => !!btn('ALLEEN SPELEN'));
  btn('ALLEEN SPELEN')!.click();
  await waitUntil(() => !!btn('▶ START'));
  btn('▶ START')!.click();
  await waitUntil(() => app!.session.state === 'countdown');
  clock.advance(6000); app!.loopTick();
  await waitUntil(() => app!.session.state === 'running');
}

describe('Sprint 8 resultaat', () => {
  it('volledige run: resultaatkaart met titel en score; één opgeslagen rit', async () => {
    const clock = await setup();
    await start(clock);
    for (let s = 0; s < 8000 && app!.session.state === 'running'; s++) { clock.advance(500); app!.loopTick(); }
    await waitUntil(() => !!document.querySelector('.s8-res-kaart'), 30000);
    expect(document.querySelector('.s8-res-titel')?.textContent).toBe('VICE CITY CHAMPION');
    expect(document.querySelector('.s8-res-score')?.textContent).toMatch(/^\$/);
    expect(document.querySelector('.s8-res-raster')?.textContent).toContain('8 VAN 8');
    expect(document.querySelector('.s8-res-overzicht')?.textContent).toContain('Ronde 8:');
    expect(document.querySelector('.s8-res-overzicht')?.textContent).toContain('Beste ronde:');
    expect(document.querySelector('.screen.summary .saved')?.textContent).toBe('Opgeslagen (afgemaakt)');
    expect(document.querySelector('.gtb-result-actions')?.textContent).not.toContain('OPSLAAN');
    await new Promise((r) => setTimeout(r, 50));
    const ritten = await new Repo<RideRecord, string>(db!, 'rideHistory').all();
    expect(ritten.filter((r) => r.gameId === 'sprint8').length).toBe(1);
  }, 15000);

  it('Stop: deelresultaat zonder officiele score, wel opgeslagen', async () => {
    const clock = await setup();
    await start(clock);
    for (let s = 0; s < 300; s++) { clock.advance(500); app!.loopTick(); }
    [...document.querySelectorAll('button')].find((b) => b.textContent === 'Stop')!.click();
    await waitUntil(() => app!.session.state === 'closed');
    await new Promise((r) => setTimeout(r, 50));
    expect(document.querySelector('.s8-res-kaart')).toBeNull();
    expect(document.querySelector('.gtb-result-status')?.textContent).toBe('GESTOPT');
    expect(document.querySelector('.celebrate')).toBeNull();
    const ritten = await new Repo<RideRecord, string>(db!, 'rideHistory').all();
    expect(ritten.length).toBe(1);
    expect(ritten[0]!.status).toBe('afgebroken');
    expect(ritten[0]!.metrics.some(m=>m.name==='GELD')).toBe(false);
  });
});
