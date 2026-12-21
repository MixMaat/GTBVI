// Free Ride in de app-shell met opslag (fake-indexeddb): profiel, instellingen, rit, eindscherm, opslag.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createApp, type App } from '../../src/app';
import { SimulatorAdapter } from '../../src/services/device/adapters/simulator';
import { ManualClock } from '../../src/core/clock';
import { openDb, Repo } from '../../src/services/storage/db';
import type { RideRecord } from '../../src/services/storage/rides';
import { freeRideModule } from '../../src/games/free-ride/game';

const flush = () => new Promise((r) => setTimeout(r, 0));
/** Wacht tot een conditie waar is (in plaats van een vaste wachttijd). */
async function waitUntil(cond: () => boolean, timeoutMs = 2000): Promise<void> {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > timeoutMs) throw new Error('waitUntil: time-out');
    await new Promise((r) => setTimeout(r, 5));
  }
}

// IndexedDB (fake) heeft meerdere taken nodig: wacht echt op de opslag
const wait = (ms = 30) => new Promise((r) => setTimeout(r, ms));
let dbN = 0;

describe('Free Ride in de app (met opslag)', () => {
  let app: App;
  let clock: ManualClock;
  let sim: SimulatorAdapter;
  let db: IDBDatabase;

  beforeEach(async () => {
    document.body.innerHTML = '';
    const root = document.createElement('div');
    document.body.appendChild(root);
    clock = new ManualClock(0);
    sim = new SimulatorAdapter(() => clock.now());
    await sim.connect();
    db = await openDb(`free-ride-app-${++dbN}`);
    app = createApp({ root, games: [freeRideModule], adapter: sim, clock, loopMs: null, db });
    await waitUntil(() => !!document.querySelector('.game-list button'));
  });

  afterEach(() => { app.shutdown(); db.close(); });

  const btn = (text: string) => [...document.querySelectorAll('button')].find((b) => b.textContent === text) as HTMLButtonElement | undefined;
  const create = async () => {
    (document.querySelector('.profile') ? btn('PROFIEL AANMAKEN') : btn('PROFIEL AANMAKEN'))?.click();
    await flush();
    const inputs = document.querySelectorAll('.profile-form input');
    (inputs[0] as HTMLInputElement).value = 'Anna';
    (inputs[1] as HTMLInputElement).value = '65';
    (inputs[2] as HTMLInputElement).value = '210';
    btn('OPSLAAN')!.click();
    await waitUntil(() => app.router.currentId === 'home' && !!document.querySelector('.profile')?.textContent?.includes('Anna'));
  };

  it('het startscherm toont Free Ride', () => {
    expect(btn('FREE RIDE')).toBeDefined();
  });

  it('zonder profiel gaat Start naar het profielscherm (geen rit zonder gewicht en FTP)', async () => {
    btn('FREE RIDE')!.click(); await waitUntil(() => app.router.currentId === 'instellingen:free-ride');
    expect(document.querySelector('.screen.settings')).not.toBeNull();
    btn('▶ Start')!.click(); await waitUntil(() => !!document.querySelector('.profile-form'));
    expect(document.querySelector('.profile-form')).not.toBeNull();
    expect(app.session.state).toBe('idle');
  });

  it('een profiel aanmaken: het verschijnt op het startscherm', async () => {
    await create();
    expect(document.querySelector('.profile')?.textContent).toContain('Anna');
    expect(document.querySelector('.profile')?.textContent).toContain('65 kg');
  });

  it('een rit: starten, rijden, stoppen, eindscherm met opslag', async () => {
    await create();
    btn('FREE RIDE')!.click(); await waitUntil(() => app.router.currentId === 'instellingen:free-ride');
    btn('▶ Start')!.click(); await waitUntil(() => app.session.state === 'countdown');
    expect(app.session.state).toBe('countdown');
    clock.advance(6000); app.loopTick();
    expect(app.session.state).toBe('running');
    for (let i = 0; i < 20; i++) { sim.emit({ power: 200, cadence: 90 }); clock.advance(1000); app.loopTick(); }
    expect(document.querySelectorAll('.hud .tile').length).toBeGreaterThanOrEqual(7);
    // Stop: rit als afgemaakt opslaan
    const stop = document.querySelector('.screen.game .stop') as HTMLButtonElement;
    stop.click(); await flush();
    btn('JA, STOPPEN')!.click(); await flush();
    app.loopTick(); await wait(60);
    expect(app.session.state).toBe('closed');
    expect(document.querySelector('.screen.summary')).not.toBeNull();
    expect(document.querySelector('.screen.summary .saved')?.textContent).toBe('Opgeslagen (afgemaakt)');
    const rides = await new Repo<RideRecord, string>(db, 'rideHistory').all();
    expect(rides.length).toBe(1);
    expect(rides[0]!.gameId).toBe('free-ride');
    expect(rides[0]!.status).toBe('afgemaakt');
    expect(rides[0]!.samples.length).toBeGreaterThan(0);
  });

  it('een te korte rit (< 10 s) wordt niet opgeslagen en het eindscherm meldt dat', async () => {
    await create();
    btn('FREE RIDE')!.click(); await waitUntil(() => app.router.currentId === 'instellingen:free-ride');
    btn('▶ Start')!.click(); await waitUntil(() => app.session.state === 'countdown');
    clock.advance(6000); app.loopTick();
    sim.emit({ power: 200, cadence: 90 }); clock.advance(2000); app.loopTick();
    const stop = document.querySelector('.screen.game .stop') as HTMLButtonElement;
    stop.click(); await flush(); btn('JA, STOPPEN')!.click(); await flush();
    app.loopTick(); await wait(60);
    expect(document.querySelector('.screen.summary .saved')?.textContent).toBe('Niet opgeslagen: te kort');
    expect(await new Repo<RideRecord, string>(db, 'rideHistory').count()).toBe(0);
  });

  it('een afgebroken rit (verlies van de trainer) wordt opgeslagen als afgebroken, zonder dubbele opslag', async () => {
    await create();
    btn('FREE RIDE')!.click(); await waitUntil(() => app.router.currentId === 'instellingen:free-ride');
    btn('▶ Start')!.click(); await waitUntil(() => app.session.state === 'countdown');
    clock.advance(6000); app.loopTick();
    // de sessie telt per stap maximaal 0,5 s: 30 stappen van 1 s is 15 s rijden (boven de 10 s-grens)
    for (let i = 0; i < 30; i++) { sim.emit({ power: 180, cadence: 85 }); clock.advance(1000); app.loopTick(); }
    // fout simuleren: de sessie sluit zichzelf
    app.session.finish('error');
    app.loopTick();
    // de opslag is asynchroon: pollen tot de rit er is (niet een vaste wachttijd)
    const repo = new Repo<RideRecord, string>(db, 'rideHistory');
    let rides: RideRecord[] = [];
    for (let i = 0; i < 300; i++) { rides = await repo.all(); if (rides.length > 0) break; await wait(10); }
    expect(rides.length).toBe(1);
    expect(rides[0]!.status).toBe('afgebroken');
  });

  it('afbreken tijdens een rit vraagt eerst om bevestiging', async () => {
    await create();
    btn('FREE RIDE')!.click(); await waitUntil(() => app.router.currentId === 'instellingen:free-ride');
    btn('▶ Start')!.click(); await waitUntil(() => app.session.state === 'countdown');
    clock.advance(6000); app.loopTick();
    const back = document.querySelector('.screen.game .abort') as HTMLButtonElement;
    back.click(); await flush();
    expect(document.querySelector('.modal h2')?.textContent).toBe('RIT AFBREKEN?');
    expect(app.session.state).toBe('running');
  });

  it('na de rit blijft Free Ride speelbaar: een tweede rit start schoon', async () => {
    await create();
    for (let rep = 0; rep < 2; rep++) {
      btn('FREE RIDE')!.click(); await waitUntil(() => app.router.currentId === 'instellingen:free-ride');
      btn('▶ Start')!.click(); await waitUntil(() => app.session.state === 'countdown');
      clock.advance(6000); app.loopTick();
      expect(app.session.state).toBe('running');
      clock.advance(1000); sim.emit({ power: 200, cadence: 90 }); app.loopTick();
      const stop = document.querySelector('.screen.game .stop') as HTMLButtonElement;
      stop.click(); await flush(); btn('JA, STOPPEN')!.click(); await flush();
      app.loopTick(); await wait(60);
      expect(app.session.state).toBe('closed');
      // terug naar het hoofdmenu via het eindscherm
      btn('NAAR HOOFDMENU')!.click(); await flush();
      expect(document.querySelector('.screen.summary')).toBeNull();
    }
  });
});

describe('opruimen: geen blijvende timers, listeners of overlays', () => {
  it('na shutdown zijn de visibility-listener en de spellus weg; er blijft geen modal achter', async () => {
    const root = document.createElement('div'); document.body.appendChild(root);
    const clock = new ManualClock(0);
    const sim = new SimulatorAdapter(() => clock.now());
    await sim.connect();
    let added = 0, removed = 0;
    const origAdd = document.addEventListener.bind(document);
    const origRemove = document.removeEventListener.bind(document);
    document.addEventListener = ((t: string, l: EventListenerOrEventListenerObject, o?: boolean | AddEventListenerOptions) => { if (t === 'visibilitychange') added++; origAdd(t, l, o); }) as typeof document.addEventListener;
    document.removeEventListener = ((t: string, l: EventListenerOrEventListenerObject, o?: boolean | EventListenerOptions) => { if (t === 'visibilitychange') removed++; origRemove(t, l, o); }) as typeof document.removeEventListener;
    try {
      const a = createApp({ root, games: [freeRideModule], adapter: sim, clock, loopMs: null });
      await flush();
      a.shutdown();
      expect(added).toBe(removed);                     // elke listener die is toegevoegd, is weer weg
      expect(document.querySelector('.modal')).toBeNull();
    } finally {
      document.addEventListener = origAdd as typeof document.addEventListener;
      document.removeEventListener = origRemove as typeof document.removeEventListener;
    }
  });
});
