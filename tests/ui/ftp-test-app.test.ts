// FTP-test in de app: start met ERG, afbreken slaat niets op, geen pauzeknop.
import { describe, it, expect, afterEach } from 'vitest';
import { createApp, type App } from '../../src/app';
import { SimulatorAdapter } from '../../src/services/device/adapters/simulator';
import { ManualClock } from '../../src/core/clock';
import { openDb, Repo } from '../../src/services/storage/db';
import { createProfile, setActiveProfile, type RideRecord } from '../../src/services/storage/rides';
import ftpTest from '../../src/games/ftp-test/game';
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
  db = await openDb(`ftp-app-${++dbN}`);
  const p = await createProfile(db, { name: 'F', kg: 75, ftp: 200 }); await setActiveProfile(db, p.id);
  app = createApp({ root, games: [freeRideModule, ftpTest], adapter: sim, clock, loopMs: null, db, wakeLockApi: undefined });
  await waitUntil(() => !!btn('ROUTE RIJDEN'));
  return { clock, sim };
}

describe('FTP-test in de app', () => {
  it('spelregels zijn optioneel en terug behoudt de FTP-start', async () => {
    await setup();
    const tile = document.querySelector<HTMLButtonElement>('button[data-game-id="ftp-test"]')!;
    expect(tile.parentElement!.querySelector('.game-rules-button')).toBeNull();
    tile.click();
    await waitUntil(() => !!btn('Spelregels'));
    expect([...document.querySelectorAll<HTMLButtonElement>('.gtb-environment-tile')].map(b=>b.dataset.environment)).toEqual(['vice-city','ocean-drive','suburbia','eindhoven','philips-stadion','holland','alkmaar','az-stadion','italy','france','colosseum','roubaix','rotterdam','de-kuip']);
    expect(document.querySelector<HTMLImageElement>('[data-environment="eindhoven"] img')?.src).toContain('eindhoven-preview.webp');
    expect(document.querySelector<HTMLImageElement>('[data-environment="philips-stadion"] img')?.src).toContain('philips-stadion-quiet-preview.webp');
    btn('Spelregels')!.click();
    await waitUntil(() => !!document.querySelector('.game-rules-screen h2'));
    expect(document.querySelector('.game-rules-screen h2')?.textContent).toBe('Most Wanted FTP Survival');
    btn('← TERUG')!.click();
    await waitUntil(() => !!btn('▶ Start'));
    btn('▶ Start')!.click();
    await waitUntil(() => app!.session.state === 'countdown');
  });

  it('start met een ERG-doel van 100 W', async () => {
    const { clock, sim } = await setup();
    document.querySelector<HTMLButtonElement>('button[data-game-id="ftp-test"]')!.click();
    await waitUntil(() => !!btn('▶ Start') || app!.session.state === 'countdown');
    if (btn('▶ Start')) btn('▶ Start')!.click();
    await waitUntil(() => app!.session.state === 'countdown');
    clock.advance(6000); app!.loopTick();
    await waitUntil(() => app!.session.state === 'running');
    sim.emit({ power: 100, cadence: 90 });
    expect(sim.commands.some((c) => c.type === 'erg' && c.value === 100)).toBe(true);
  });

  it('geen pauzeknop tijdens de FTP-test', async () => {
    const { clock, sim } = await setup();
    document.querySelector<HTMLButtonElement>('button[data-game-id="ftp-test"]')!.click();
    await waitUntil(() => !!btn('▶ Start') || app!.session.state === 'countdown');
    if (btn('▶ Start')) btn('▶ Start')!.click();
    await waitUntil(() => app!.session.state === 'countdown');
    clock.advance(6000); app!.loopTick();
    await waitUntil(() => app!.session.state === 'running');
    sim.emit({ power: 100, cadence: 90 });
    expect(document.querySelector<HTMLButtonElement>('.screen.game .pause-toggle')?.hidden).toBe(true);
  });

  it('afbreken slaat geen FTP-resultaat op', async () => {
    const { clock, sim } = await setup();
    document.querySelector<HTMLButtonElement>('button[data-game-id="ftp-test"]')!.click();
    await waitUntil(() => !!btn('▶ Start') || app!.session.state === 'countdown');
    if (btn('▶ Start')) btn('▶ Start')!.click();
    await waitUntil(() => app!.session.state === 'countdown');
    clock.advance(6000); app!.loopTick();
    await waitUntil(() => app!.session.state === 'running');
    for (let i = 0; i < 70; i++) { sim.emit({ power: 150, cadence: 90 }); clock.advance(1000); app!.loopTick(); }
    [...document.querySelectorAll('button')].find((b) => b.textContent === 'Stop')!.click();
    await waitUntil(() => app!.session.state === 'closed');
    await new Promise((r) => setTimeout(r, 50));
    const partial = await new Repo<RideRecord, string>(db!, 'rideHistory').all();
    expect(partial.length).toBe(1);
    expect(partial[0]!.status).toBe('afgebroken');
    expect(partial[0]!.metrics.some(m => m.name === 'FTP')).toBe(false);
    expect(document.querySelector('.gtb-result-card')).not.toBeNull();
  });
});
