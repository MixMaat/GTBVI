// Shell-beleid per spel (fase 1): afbreken, pauzeren, verlies, dubbele gebeurtenissen, opslag.
// Gebruikt nepmodules met de id's ftp-test, sprint8 en vluchten: de echte spelmodules bestaan nog niet.
import { describe, it, expect, afterEach, vi } from 'vitest';
import { createApp, type App } from '../../src/app';
import { SimulatorAdapter } from '../../src/services/device/adapters/simulator';
import { ManualClock } from '../../src/core/clock';
import { openDb, Repo } from '../../src/services/storage/db';
import { createProfile, setActiveProfile, saveRide, type RideRecord } from '../../src/services/storage/rides';

// saveRide wordt in deze file gespied, zodat we een echte uitzondering bij opslaan kunnen afdwingen.
vi.mock('../../src/services/storage/rides', async (orig) => {
  const m = await orig<typeof import('../../src/services/storage/rides')>();
  return { ...m, saveRide: vi.fn(m.saveRide) };
});
import { freeRideModule } from '../../src/games/free-ride/game';
import type { GameContext, GameModule, GameResult, StopReason } from '../../src/types/game';

let dbN = 0;
let app: App | null = null;
let db: IDBDatabase | null = null;
afterEach(() => {
  app?.shutdown(); app = null;
  db?.close(); db = null;
  delete (document as unknown as { visibilityState?: string }).visibilityState;   // herstel de standaardwaarde
});

async function waitUntil(cond: () => boolean, ms = 2500): Promise<void> {
  const t0 = Date.now();
  while (!cond()) { if (Date.now() - t0 > ms) throw new Error('waitUntil: time-out'); await new Promise((r) => setTimeout(r, 5)); }
}
const startKnop = () => (([...document.querySelectorAll('button')].find((b) => b.textContent === '▶ Start') ?? [...document.querySelectorAll('button')].find((b) => b.textContent === '▶ START')) as HTMLButtonElement | undefined);
const btn = (t: string) => [...document.querySelectorAll('button')].find((b) => b.textContent === t) as HTMLButtonElement | undefined;

interface Log { stops: StopReason[]; disposed: number; lease: number; releasedLease: number; reconnectSeen: boolean }

/** Nepmodule: telt stop-aanroepen en dispose, en geeft alleen een resultaat bij reason 'finished' (contractregel). */
function nepModule(id: string, log: Log, opts: { control: 'erg' | 'sim'; doneAfterS?: number; geefResultaatBijAfbreken?: boolean } = { control: 'erg' }): GameModule {
  return {
    meta: { id, title: id.toUpperCase(), icon: '•', description: 'test', category: 'training', order: 0, kind: 'offline',
      requires: { control: opts.control }, controls: [] },
    create(ctx: GameContext) {
      let lease: ReturnType<typeof ctx.device.requestControl> = null;
      let x = 0;
      return {
        prepare() {},
        start() { lease = ctx.device.requestControl(opts.control); if (lease) log.lease++; },
        update(dt: number) { x += dt; lease?.touch(); },
        render() {},
        hud() { return { fields: [{ key: '_done', value: opts.doneAfterS !== undefined && x >= opts.doneAfterS ? 1 : 0 }] }; },
        handle() {}, pause() {}, resume() { lease = ctx.device.requestControl(opts.control); if (lease) log.lease++; },
        stop(reason: StopReason): GameResult | null {
          log.stops.push(reason);
          const geef = reason === 'finished' || opts.geefResultaatBijAfbreken === true;
          return geef ? { gameId: id, startedAt: 0, durationS: x, metrics: [{ name: 'test', value: 1, unit: '' }], samples: [] } : null;
        },
        dispose() { log.disposed++; if (lease) { lease.release(); log.releasedLease++; lease = null; } },
      };
    },
  } as unknown as GameModule;
}

async function setup(modules: GameModule[]) {
  document.body.innerHTML = '';
  const root = document.createElement('div'); document.body.appendChild(root);
  const clock = new ManualClock(0);
  const sim = new SimulatorAdapter(() => clock.now()); await sim.connect();
  db = await openDb(`shell-beleid-${++dbN}`);
  const p = await createProfile(db, { name: 'T', kg: 75, ftp: 200 }); await setActiveProfile(db, p.id);
  app = createApp({ root, games: [freeRideModule, ...modules], adapter: sim, clock, loopMs: null, db, wakeLockApi: undefined });
  await waitUntil(() => !!btn('ROUTE RIJDEN'));
  return { clock, sim };
}

/** Start een spel tot 'running'. */
async function start(clock: ManualClock, sim: SimulatorAdapter, naam: string): Promise<void> {
  const tile = document.querySelector<HTMLButtonElement>(`button[data-game-id="${naam.toLowerCase()}"]`);
  expect(tile).not.toBeNull();
  tile!.click();
  if (['SPRINT8', 'VLUCHTEN'].includes(naam)) {
    await waitUntil(() => !!btn('ALLEEN SPELEN'));
    btn('ALLEEN SPELEN')!.click();
  }
  await waitUntil(() => !!startKnop() || app!.session.state === 'countdown');
  if (startKnop()) startKnop()!.click();
  await waitUntil(() => app!.session.state === 'countdown');
  clock.advance(6000); app!.loopTick();
  await waitUntil(() => app!.session.state === 'running');
  sim.emit({ power: 150, cadence: 85 });
}
function zetZichtbaarheid(v: 'hidden' | 'visible'): void {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v });
  document.dispatchEvent(new Event('visibilitychange'));
}
async function ritten(): Promise<RideRecord[]> {
  return new Repo<RideRecord, string>(db!, 'rideHistory').all();
}
const nieuwLog = (): Log => ({ stops: [], disposed: 0, lease: 0, releasedLease: 0, reconnectSeen: false });

describe('afbreken en opruimen (FTP-test, Sprint 8, Vluchten)', () => {
  it('afbreken tijdens countdown: sessie dicht, module opgeruimd, geen opslag', async () => {
    const log = nieuwLog();
    await setup([nieuwModule('sprint8', log)]);
    btn('SPRINT8')!.click();
    await waitUntil(() => !!btn('ALLEEN SPELEN'));
    btn('ALLEEN SPELEN')!.click();
    await waitUntil(() => !!startKnop() || app!.session.state === 'countdown');
    if (startKnop()) startKnop()!.click();
    await waitUntil(() => app!.session.state === 'countdown');
    zetZichtbaarheid('hidden');
    expect(app!.session.state).toBe('closed');
    expect(log.disposed).toBe(1);
    expect(log.stops).toEqual(['user']);
    expect((await ritten()).length).toBe(0);
  });

  it('afbreken tijdens running (achtergrond): FTP-test breekt af, niets opgeslagen', async () => {
    const log = nieuwLog();
    const { clock, sim } = await setup([nieuwModule('ftp-test', log, { control: 'erg' })]);
    await start(clock, sim, 'FTP-TEST');
    zetZichtbaarheid('hidden');
    expect(app!.session.state).toBe('closed');
    expect(log.stops).toEqual(['user']);
    expect((await ritten()).length).toBe(0);
  });

  it('verbindingsverlies tijdens running: Sprint 8 breekt af, geen opslag', async () => {
    const log = nieuwLog();
    const { clock, sim } = await setup([nieuwModule('sprint8', log)]);
    await start(clock, sim, 'SPRINT8');
    sim.forceDisconnect();
    expect(app!.session.state).toBe('closed');
    expect(log.stops).toEqual(['disconnect']);
    expect((await ritten()).length).toBe(0);
  });

  it('verbindingsverlies tijdens running: Vluchten breekt af (geen herstelperiode)', async () => {
    const log = nieuwLog();
    const { clock, sim } = await setup([nieuwModule('vluchten', log)]);
    await start(clock, sim, 'VLUCHTEN');
    sim.forceDisconnect();
    expect(app!.session.state).toBe('closed');
    expect(log.stops).toEqual(['disconnect']);
  });

  it('dubbele afbreekgebeurtenissen: één opruiming, één stopcommando', async () => {
    const log = nieuwLog();
    const { clock, sim } = await setup([nieuwModule('sprint8', log)]);
    await start(clock, sim, 'SPRINT8');
    zetZichtbaarheid('hidden');
    zetZichtbaarheid('hidden');
    sim.forceDisconnect();
    expect(log.disposed).toBe(1);
    expect(log.stops).toEqual(['user']);
    expect(sim.commands.filter((c) => c.type === 'stop').length).toBe(1);
  });

  it('een te korte afgebroken sessie wordt niet opgeslagen, ook met resultaat', async () => {
    const log = nieuwLog();
    const { clock, sim } = await setup([nieuwModule('sprint8', log, { control: 'erg', geefResultaatBijAfbreken: true })]);
    await start(clock, sim, 'SPRINT8');
    zetZichtbaarheid('hidden');
    await new Promise((r) => setTimeout(r, 50));
    expect((await ritten()).length).toBe(0);
  });
});

describe('Vluchten: pauzeren en hervatten', () => {
  it('heeft een pauzeknop en pauzeert bij achtergrond, zonder auto-hervatten', async () => {
    const log = nieuwLog();
    const { clock, sim } = await setup([nieuwModule('vluchten', log)]);
    await start(clock, sim, 'VLUCHTEN');
    expect(btn('⏸ Pauze')).toBeDefined();
    zetZichtbaarheid('hidden');
    expect(app!.session.state).toBe('paused');
    expect(sim.commands.some((c) => c.type === 'stop')).toBe(true);     // trainer veilig vrijgegeven
    zetZichtbaarheid('visible');
    expect(app!.session.state).toBe('paused');                          // geen automatisch hervatten
  });

  it('hervat uitsluitend via de handmatige knop', async () => {
    const log = nieuwLog();
    const { clock, sim } = await setup([nieuwModule('vluchten', log)]);
    await start(clock, sim, 'VLUCHTEN');
    zetZichtbaarheid('hidden');
    zetZichtbaarheid('visible');
    expect(app!.session.state).toBe('paused');
    const popup = document.querySelector<HTMLButtonElement>('.pause-panel .pause-resume')!;
    expect(popup).not.toBeNull();
    popup.dispatchEvent(new Event('pointerdown', { bubbles:true }));
    for (let i=0;i<5;i++) { clock.advance(100); app!.loopTick(); }
    expect(document.querySelector('.pause-panel .pause-resume')).toBe(popup);
    expect(popup.isConnected).toBe(true);
    popup.click();
    await waitUntil(() => app!.session.state === 'running');
    expect(document.querySelector<HTMLElement>('.pause-panel')!.hidden).toBe(true);
    expect(app!.session.state).toBe('running');
  });
});

describe('FTP-test en Sprint 8: geen pauzeknop', () => {
  it('FTP-test en Sprint 8 tonen geen pauzeknop', async () => {
    const { clock, sim } = await setup([nieuwModule('ftp-test', nieuwLog()), nieuwModule('sprint8', nieuwLog())]);
    await start(clock, sim, 'FTP-TEST');
    expect(document.querySelector<HTMLButtonElement>('.screen.game .pause-toggle')?.hidden).toBe(true);
  });
});

describe('opslagfout: zichtbaar, nooit stil', () => {
  it('uitzondering bij opslaan geeft een zichtbare melding (geen stille fout)', async () => {
    const log = nieuwLog();
    const { clock, sim } = await setup([nieuwModule('vluchten', log, { control: 'erg', doneAfterS: 2 })]);
    vi.mocked(saveRide).mockRejectedValueOnce(new Error('schijf vol'));
    await start(clock, sim, 'VLUCHTEN');
    for (let i = 0; i < 4; i++) { clock.advance(1000); app!.loopTick(); }   // laat het spel voltooien
    await waitUntil(() => log.stops.includes('finished'));
    await waitUntil(() => (document.body.textContent ?? '').includes('kon niet worden opgeslagen'));
    expect(log.stops).toContain('finished');
    expect(document.body.textContent ?? '').toContain('De rit kon niet worden opgeslagen.');
  });
});

describe('bestaand gedrag ongewijzigd', () => {
  it('Free Ride: achtergrond pauzeert (ongewijzigd, niet afbreken)', async () => {
    const { clock, sim } = await setup([]);
    btn('FREE RIDE')!.click();
    await waitUntil(() => !!startKnop());
    startKnop()!.click();
    await waitUntil(() => app!.session.state === 'countdown');
    clock.advance(6000); app!.loopTick();
    await waitUntil(() => app!.session.state === 'running');
    sim.emit({ power: 150, cadence: 85 });
    zetZichtbaarheid('hidden');
    expect(app!.session.state).toBe('paused');
  });
});

/** Nepmodule-fabriek met de vereiste velden voor de test. */
function nieuwModule(id: string, log: Log, opts: { control: 'erg' | 'sim'; doneAfterS?: number; geefResultaatBijAfbreken?: boolean } = { control: 'erg' }): GameModule {
  return nepModule(id, log, opts);
}
