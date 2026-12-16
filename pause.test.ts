// B1/B2 in de app: pauzeren bij verbergen, niet automatisch hervatten, geen gegevensverlies bij Bluetooth-
// onderbreking, beëindigen versus afbreken, concept-opslag, en de Wake Lock met fallback.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createApp, type App } from '../../src/app';
import { SimulatorAdapter } from '../../src/services/device/adapters/simulator';
import { ManualClock } from '../../src/core/clock';
import { openDb, Repo } from '../../src/services/storage/db';
import { createProfile, setActiveProfile, loadDraft, type RideRecord } from '../../src/services/storage/rides';
import { freeRideModule } from '../../src/games/free-ride/game';
import type { WakeLockApi } from '../../src/services/wakelock/wakelock';

const wait = (ms = 30) => new Promise((r) => setTimeout(r, ms));
async function waitUntil(cond: () => boolean, timeoutMs = 2000): Promise<void> {
  const t0 = Date.now();
  while (!cond()) { if (Date.now() - t0 > timeoutMs) throw new Error('waitUntil: time-out'); await new Promise((r) => setTimeout(r, 5)); }
}
let dbN = 0;

function fakeWake(opts: { fail?: boolean } = {}) {
  let requests = 0, releases = 0;
  const api: WakeLockApi = {
    request: async () => { requests++; if (opts.fail) throw new Error('NotAllowedError'); return { release: () => { releases++; } }; },
  };
  return { api, counts: () => ({ requests, releases }) };
}

function setVisibility(v: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', { value: v, configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
}

describe('ritcyclus met pauzeren, hervatten en afbreken', () => {
  let app: App;
  let clock: ManualClock;
  let sim: SimulatorAdapter;
  let db: IDBDatabase;
  let wake: ReturnType<typeof fakeWake>;

  const btn = (t: string) => [...document.querySelectorAll('button')].find((b) => b.textContent === t) as HTMLButtonElement | undefined;
  const pauseText = () => document.querySelector('.pause-panel')?.textContent ?? '';

  async function boot(withWake = true) {
    document.body.innerHTML = '';
    const root = document.createElement('div'); document.body.appendChild(root);
    clock = new ManualClock(0);
    sim = new SimulatorAdapter(() => clock.now());
    await sim.connect();
    db = await openDb(`pause-test-${++dbN}`);
    const p = await createProfile(db, { name: 'Test', kg: 75, ftp: 200 });
    await setActiveProfile(db, p.id);
    wake = fakeWake();
    app = createApp({ root, games: [freeRideModule], adapter: sim, clock, loopMs: null, db, wakeLockApi: withWake ? wake.api : undefined });
    await waitUntil(() => !!document.querySelector('.game-list button'));
  }

  /** Start een rit en laat hem een paar seconden rijden. */
  async function startRide(seconds = 4) {
    btn('FREE RIDE')!.click(); await wait();
    btn('▶ Start')!.click(); await wait();
    clock.advance(3000); app.loopTick();
    for (let i = 0; i < seconds; i++) { sim.emit({ power: 200, cadence: 90 }); clock.advance(1000); app.loopTick(); }
  }

  beforeEach(async () => { await boot(); });
  afterEach(() => { setVisibility('visible'); app.shutdown(); db.close(); });

  it('scherm uit / app naar de achtergrond: de rit pauzeert, de trainer wordt vrijgegeven', async () => {
    await startRide();
    expect(app.session.state).toBe('running');
    setVisibility('hidden');
    expect(app.session.state).toBe('paused');
    expect(sim.commands.at(-1)).toEqual({ type: 'stop' });   // weerstand naar nul
    expect(app.session.isActive).toBe(true);                  // NIET afgebroken
  });

  it('na terugkeer hervat de rit NIET vanzelf; het pauzepaneel meldt dat de rit gepauzeerd is', async () => {
    await startRide();
    setVisibility('hidden');
    setVisibility('visible');
    for (let i = 0; i < 5; i++) { clock.advance(1000); app.loopTick(); }
    expect(app.session.state).toBe('paused');
    expect(pauseText()).toContain('achtergrond');
    expect(document.querySelector('.pause-panel')?.hasAttribute('hidden')).toBe(false);
  });

  it('de gebruiker hervat zelf met de Hervat-knop', async () => {
    await startRide();
    setVisibility('hidden'); setVisibility('visible');
    btn('▶ Hervat')!.click(); await wait();
    expect(app.session.state).toBe('running');
    expect(pauseText()).toBe('');
  });

  it('tijdens de pauze gaan de ritgegevens niet verloren (de tijd loopt niet door)', async () => {
    await startRide(6);
    const before = app.session.hud()!.fields.find((f) => f.key === 'time')!.value;
    setVisibility('hidden');
    for (let i = 0; i < 20; i++) { clock.advance(1000); app.loopTick(); }
    const after = app.session.hud()!.fields.find((f) => f.key === 'time')!.value;
    expect(after).toBe(before);                               // gepauzeerd = stilstaande klok
  });

  it('de actuele status wordt bij pauzeren veilig bewaard als concept', async () => {
    await startRide(6);
    setVisibility('hidden');
    await wait(50);
    const d = await loadDraft(db);
    expect(d).not.toBeNull();
    expect(d!.reason).toBe('achtergrond');
    expect(d!.elapsedS).toBeGreaterThan(0);
  });

  it('een tijdelijke Bluetooth-onderbreking pauzeert en wist geen gegevens; hervatten is weer een gebruikersactie', async () => {
    await startRide(6);
    sim.forceDisconnect();                                    // trainer weg
    expect(app.session.state).toBe('paused');
    expect(pauseText()).toContain('verbinding met de trainer');
    await wait(50);
    expect((await loadDraft(db))?.reason).toBe('trainer');
    // herverbinden: er wordt niet automatisch hervat
    sim.emit({ power: 180, cadence: 85 });
    for (let i = 0; i < 3; i++) { clock.advance(1000); app.loopTick(); }
    expect(app.session.state).toBe('paused');
  });

  it('beëindigen (Stop, JA) = afgemaakt en opgeslagen', async () => {
    await startRide(30);
    btn('⏹ Stop')!.click(); await wait();
    btn('JA, STOPPEN')!.click(); await wait();
    app.loopTick(); await wait(80);
    const rides = await new Repo<RideRecord, string>(db, 'rideHistory').all();
    expect(rides.map((r) => r.status)).toEqual(['afgemaakt']);
  });

  it('afbreken (Afbreken, JA) = afgebroken, maar wel opgeslagen', async () => {
    await startRide(30);
    btn('✖ Afbreken')!.click(); await wait();
    btn('JA, AFBREKEN')!.click(); await wait();
    app.loopTick(); await wait(80);
    const rides = await new Repo<RideRecord, string>(db, 'rideHistory').all();
    expect(rides.map((r) => r.status)).toEqual(['afgebroken']);
    expect(await loadDraft(db)).toBeNull();                   // concept opgeruimd
  });

  it('afbreken met NEE laat de rit gewoon doorgaan', async () => {
    await startRide(4);
    btn('✖ Afbreken')!.click(); await wait();
    btn('NEE')!.click(); await wait();
    expect(app.session.state).toBe('running');
  });

  it('een concept van een eerdere sessie wordt als "onafgemaakt" getoond en kan worden opgeslagen', async () => {
    await startRide(30);
    setVisibility('hidden');
    await wait(50);
    // app "herstart": nieuwe instantie op dezelfde database
    app.shutdown();
    document.body.innerHTML = '';
    const root = document.createElement('div'); document.body.appendChild(root);
    app = createApp({ root, games: [freeRideModule], adapter: sim, clock, loopMs: null, db, wakeLockApi: wake.api });
    await wait(); await wait();
    expect(document.querySelector('.draft')?.textContent).toContain('Onafgemaakte rit gevonden');
    expect(document.querySelector('.draft')?.textContent).toContain('niet meer worden hervat');
    btn('OPSLAAN ALS AFGEBROKEN')!.click(); await wait(80);
    const rides = await new Repo<RideRecord, string>(db, 'rideHistory').all();
    expect(rides.map((r) => r.status)).toEqual(['afgebroken']);
    expect(await loadDraft(db)).toBeNull();
  });

  it('wegooien van een concept verwijdert het zonder opslag', async () => {
    await startRide(30);
    setVisibility('hidden'); await wait(50);
    app.shutdown();
    document.body.innerHTML = '';
    const root = document.createElement('div'); document.body.appendChild(root);
    app = createApp({ root, games: [freeRideModule], adapter: sim, clock, loopMs: null, db, wakeLockApi: wake.api });
    await wait(); await wait();
    btn('WEGGOOIEN')!.click(); await wait(80);
    expect(await loadDraft(db)).toBeNull();
    expect(await new Repo<RideRecord, string>(db, 'rideHistory').count()).toBe(0);
  });
});

describe('Wake Lock tijdens een rit (B2)', () => {
  let app: App; let clock: ManualClock; let sim: SimulatorAdapter; let db: IDBDatabase;
  const btn = (t: string) => [...document.querySelectorAll('button')].find((b) => b.textContent === t) as HTMLButtonElement | undefined;

  async function setup(wakeApi: WakeLockApi | undefined) {
    document.body.innerHTML = '';
    const root = document.createElement('div'); document.body.appendChild(root);
    clock = new ManualClock(0);
    sim = new SimulatorAdapter(() => clock.now()); await sim.connect();
    db = await openDb(`wake-test-${++dbN}`);
    const p = await createProfile(db, { name: 'W', kg: 75, ftp: 200 }); await setActiveProfile(db, p.id);
    app = createApp({ root, games: [freeRideModule], adapter: sim, clock, loopMs: null, db, wakeLockApi: wakeApi });
    await wait(); await wait();
    btn('FREE RIDE')!.click(); await wait();
    btn('▶ Start')!.click(); await wait();
    clock.advance(3000); app.loopTick();
  }

  afterEach(() => { app.shutdown(); db.close(); });

  it('tijdens een actieve rit wordt het scherm aangehouden, en bij pauzeren vrijgegeven', async () => {
    const w = fakeWake();
    await setup(w.api);
    app.loopTick(); await wait();
    expect(w.counts().requests).toBeGreaterThanOrEqual(1);
    btn('⏸ Pauze')!.click(); await wait();
    expect(w.counts().releases).toBeGreaterThanOrEqual(1);
  });

  it('bij hervatten wordt de Wake Lock opnieuw aangevraagd', async () => {
    const w = fakeWake();
    await setup(w.api);
    app.loopTick(); await wait();
    btn('⏸ Pauze')!.click(); await wait();
    const before = w.counts().requests;
    btn('▶ Hervat')!.click(); await wait();
    expect(w.counts().requests).toBeGreaterThan(before);
  });

  it('fallback: zonder Wake Lock draait de rit gewoon door (geen fout, wel een melding)', async () => {
    await setup(undefined);
    for (let i = 0; i < 5; i++) { sim.emit({ power: 180, cadence: 85 }); clock.advance(1000); app.loopTick(); }
    expect(app.session.state).toBe('running');
  });

  it('fallback: een geweigerde Wake Lock blokkeert de rit niet', async () => {
    const w = fakeWake({ fail: true });
    await setup(w.api);
    for (let i = 0; i < 5; i++) { sim.emit({ power: 180, cadence: 85 }); clock.advance(1000); app.loopTick(); await wait(5); }
    expect(app.session.state).toBe('running');
  });
});
