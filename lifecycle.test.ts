// Free Ride in de volledige keten: GameSession -> DeviceManager -> FtmsAdapter (nepbluetooth) of simulator.
import { describe, it, expect } from 'vitest';
import { GameSession } from '../../src/core/session';
import { DeviceManager } from '../../src/services/device/manager';
import { FtmsAdapter } from '../../src/services/device/adapters/ftms';
import { SimulatorAdapter } from '../../src/services/device/adapters/simulator';
import { freeRideModule } from '../../src/games/free-ride/game';
import { FakeTrainer } from '../ftms/fake-ble';
import { FakeTimers } from '../ftms/timers';
import type { GameModule } from '../../src/types/game';

const PARAMS = { theme: 'kust', kg: 75, ftp: 250 };

async function ftmsRig(trainerOpts: ConstructorParameters<typeof FakeTrainer>[0] = {}) {
  const trainer = new FakeTrainer(trainerOpts);
  const timers = new FakeTimers();
  const logs: string[] = [];
  const adapter = new FtmsAdapter({ ble: trainer.layer(), clock: { now: () => timers.now() }, log: (_l, m) => logs.push(m), timers });
  let watchdog: (() => void) | null = null;
  const device = new DeviceManager({
    adapter, clock: { now: () => timers.now() }, log: (_l, m) => logs.push(m), watchdogMs: 3000,
    timers: { setInterval: (fn) => { watchdog = fn; return 1; }, clearInterval: () => { watchdog = null; } },
  });
  const c = device.connect();
  await timers.advance(0);
  await c;
  let n = 0;
  const session = (game: GameModule = freeRideModule) => {
    const s = new GameSession({ device, clock: { now: () => timers.now() }, log: (_l, m) => logs.push(m), sessionId: `ride-${++n}` });
    s.open(game, PARAMS);
    s.beginCountdown(timers.now());
    s.tick();
    return s;
  };
  return { trainer, timers, device, adapter, logs, session, runWatchdog: () => watchdog?.() };
}

describe('Free Ride – levenscyclus met de echte keten (FTMS, nepbluetooth)', () => {
  it('normaal starten en beëindigen: helling naar de trainer, stop naar de trainer, resultaat aanwezig', async () => {
    const r = await ftmsRig();
    const s = r.session();
    await r.timers.settle();
    expect(r.trainer.writes.some((w) => w[0] === 0x11)).toBe(true);     // SIM-helling verstuurd
    for (let i = 0; i < 20; i++) { await r.timers.advance(500); s.tick(); }
    const result = s.finish('finished');
    await r.timers.settle();
    expect(result?.gameId).toBe('free-ride');
    expect(r.trainer.writes.at(-1)).toEqual([0x08, 0x01]);              // veilige stand
    expect(s.state).toBe('closed');
  });

  it('afbreken (tab verborgen / pagina verlaten): trainer naar stop, geen resultaat', async () => {
    const r = await ftmsRig();
    const s = r.session();
    await r.timers.settle();
    s.abandon();
    await r.timers.settle();
    expect(r.trainer.writes.at(-1)).toEqual([0x08, 0x01]);
    expect(s.state).toBe('closed');
  });

  it('fout tijdens de rit: sessie sluit veilig, trainer krijgt stop; gegevens tot dan blijven als afgebroken rit beschikbaar', async () => {
    const r = await ftmsRig();
    const broken: GameModule = { ...freeRideModule, create: (ctx) => {
      const inner = freeRideModule.create(ctx);
      return { ...inner, update(dt, f) { inner.update(dt, f); throw new Error('spelfout'); } };
    } };
    const s = r.session(broken);
    await r.timers.settle();
    s.tick();
    await r.timers.settle();
    expect(s.state).toBe('closed');
    expect(r.trainer.writes.at(-1)).toEqual([0x08, 0x01]);
    // Regel: een door een fout gestopte rit levert de gegevens tot dan toe op (completed=false).
    expect(s.result?.gameId).toBe('free-ride');
  });

  it('Bluetooth-verlies tijdens de rit: rit pauzeert, het spel stuurt daarna geen helling meer', async () => {
    const r = await ftmsRig();
    const s = r.session();
    await r.timers.settle();
    const before = r.trainer.writes.length;
    r.trainer.drop();
    expect(s.state).toBe('paused');
    await r.timers.settle();
    expect(r.trainer.writes.slice(before).every((w) => w[0] !== 0x11)).toBe(true);
  });

  it('opnieuw verbinden: rit hervat en de besturing wordt opnieuw aangevraagd', async () => {
    const r = await ftmsRig();
    const s = r.session();
    await r.timers.settle();
    r.trainer.drop();
    expect(s.state).toBe('paused');
    await r.timers.advance(600);                                        // herverbinden (0,5 s backoff)
    await r.timers.settle();
    expect(r.adapter.state).toBe('connected');
    s.resume();
    await r.timers.settle();
    expect(s.state).toBe('running');
    expect(r.trainer.writes.filter((w) => w[0] === 0x00).length).toBe(2);   // besturing opnieuw gevraagd
    s.finish('user');
  });

  it('spel reageert niet meer: watchdog geeft de trainer vrij', async () => {
    const r = await ftmsRig();
    r.session();
    await r.timers.settle();
    await r.timers.advance(3500);                                       // geen update/touch meer
    r.runWatchdog();
    await r.timers.settle();
    expect(r.trainer.writes.at(-1)).toEqual([0x08, 0x01]);
  });

  it('wisselen naar een ander scherm (afsluiten) laat geen timers achter van de rit', async () => {
    const r = await ftmsRig();
    const s = r.session();
    await r.timers.settle();
    s.finish('user');
    await r.timers.settle();
    expect(r.timers.pending()).toBe(0);
  });

  it('na een rit kan een nieuwe rit schoon starten en stuurt weer helling', async () => {
    const r = await ftmsRig();
    const s1 = r.session();
    await r.timers.settle();
    s1.finish('user');
    await r.timers.settle();
    const before = r.trainer.writes.filter((w) => w[0] === 0x11).length;
    const s2 = r.session();
    await r.timers.settle();
    expect(s2.state).toBe('running');
    // de adapter heeft de besturing al open; de nieuwe rit stuurt direct weer de helling
    expect(r.trainer.writes.filter((w) => w[0] === 0x11).length).toBeGreaterThan(before);
    s2.finish('user');
  });
});

describe('Free Ride – met de simulator (geen Bluetooth)', () => {
  it('werkt volledig met de simulator; de rit telt vermogen en afstand mee', async () => {
    const timers = new FakeTimers();
    const sim = new SimulatorAdapter(() => timers.now());
    await sim.connect();
    const device = new DeviceManager({ adapter: sim, clock: { now: () => timers.now() }, log: () => {}, timers: { setInterval: () => 0, clearInterval: () => {} } });
    const s = new GameSession({ device, clock: { now: () => timers.now() }, log: () => {}, sessionId: 'sim-1' });
    s.open(freeRideModule, PARAMS);
    s.beginCountdown(0);
    s.tick();
    for (let i = 0; i < 30; i++) {
      sim.emit({ power: 200, cadence: 90 });
      await timers.advance(1000);
      s.tick();
    }
    const res = s.finish('user');
    expect(res!.durationS).toBeGreaterThan(0);
    expect(res!.metrics.find((m) => m.name === 'afstand')!.value).toBeGreaterThan(0);
    expect(sim.commands.at(-1)).toEqual({ type: 'stop' });
    device.dispose();
  });
});
