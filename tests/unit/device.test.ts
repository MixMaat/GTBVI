import { describe, it, expect, beforeEach, vi } from 'vitest';
import { DeviceManager, LIMITS } from '../../src/services/device/manager';
import { SimulatorAdapter } from '../../src/services/device/adapters/simulator';
import { ManualClock } from '../../src/core/clock';

// Timer-injectie: we roepen de watchdog zelf aan, zodat de test deterministisch is.
function setup(opts: { watchdogMs?: number; staleMs?: number } = {}) {
  const clock = new ManualClock(0);
  const adapter = new SimulatorAdapter(() => clock.now());
  const logs: string[] = [];
  let tick: (() => void) | null = null;
  const timers = {
    setInterval: (fn: () => void) => { tick = fn; return 1; },
    clearInterval: () => { tick = null; },
  };
  const manager = new DeviceManager({
    adapter, clock, timers, log: (_l, m) => logs.push(m),
    watchdogMs: opts.watchdogMs ?? 3000, staleMs: opts.staleMs ?? 2000,
  });
  const runWatchdog = () => tick?.();
  return { clock, adapter, manager, logs, runWatchdog };
}

describe('DeviceManager – verbinding en sensoren', () => {
  it('snapshot is leeg (null) zolang er geen verbinding is', () => {
    const { manager } = setup();
    expect(manager.snapshot()).toEqual({ power: null, cadence: null, speed: null });
  });

  it('snapshot levert waarden zolang de meting vers is', async () => {
    const { manager, adapter } = setup();
    await manager.connect();
    adapter.emit({ power: 210, cadence: 88, speed: 31 });
    expect(manager.snapshot()).toEqual({ power: 210, cadence: 88, speed: 31 });
  });

  it('verouderde metingen worden null (geen oude waarde tonen)', async () => {
    const { manager, adapter, clock } = setup({ staleMs: 2000 });
    await manager.connect();
    adapter.emit({ power: 210 });
    clock.advance(2500);
    expect(manager.snapshot().power).toBeNull();
  });
});

describe('DeviceManager – trainerbesturing (lease)', () => {
  let s: ReturnType<typeof setup>;
  beforeEach(async () => {
    s = setup();
    await s.manager.connect();
  });

  it('één eigenaar tegelijk: een tweede aanvraag krijgt null', () => {
    const a = s.manager.requestControl('sessie-a', 'erg');
    const b = s.manager.requestControl('sessie-b', 'erg');
    expect(a).not.toBeNull();
    expect(b).toBeNull();
  });

  it('dezelfde eigenaar mag opnieuw aanvragen (zelfde sessie)', () => {
    expect(s.manager.requestControl('sessie-a', 'erg')).not.toBeNull();
    expect(s.manager.requestControl('sessie-a', 'erg')).not.toBeNull();
  });

  it('geen lease zonder verbinding', async () => {
    await s.manager.disconnect();
    expect(s.manager.requestControl('sessie-a', 'erg')).toBeNull();
  });

  it('vermogen wordt begrensd op de limieten (0 – 1500 W)', () => {
    const lease = s.manager.requestControl('a', 'erg')!;
    lease.setTargetPower(5000);
    lease.setTargetPower(-40);
    const vals = s.adapter.commands.filter((c) => c.type === 'erg').map((c) => c.value);
    expect(vals).toEqual([LIMITS.maxPowerW, LIMITS.minPowerW]);
  });

  it('helling wordt begrensd op −20 … +20 %', () => {
    const lease = s.manager.requestControl('a', 'sim')!;
    lease.setSimulation(45);
    lease.setSimulation(-45);
    const vals = s.adapter.commands.filter((c) => c.type === 'sim').map((c) => c.value);
    expect(vals).toEqual([LIMITS.maxGradePct, LIMITS.minGradePct]);
  });

  it('release() geeft de trainer veilig vrij (safeStop) en maakt de lease inactief', () => {
    const lease = s.manager.requestControl('a', 'erg')!;
    lease.release();
    expect(lease.active).toBe(false);
    expect(s.adapter.commands.at(-1)?.type).toBe('stop');
    expect(() => lease.setTargetPower(100)).toThrow();
  });

  it('na vrijgave kan een andere eigenaar weer de trainer krijgen', () => {
    s.manager.requestControl('a', 'erg')!.release();
    expect(s.manager.requestControl('b', 'erg')).not.toBeNull();
  });

  it('een mislukt commando geeft de trainer toch veilig vrij (geen blijvende weerstand)', () => {
    const lease = s.manager.requestControl('a', 'erg')!;
    s.adapter.failNextPower = true;
    lease.setTargetPower(200);             // gooit intern, wordt opgevangen
    expect(lease.active).toBe(false);
    expect(s.adapter.commands.at(-1)?.type).toBe('stop');
    expect(s.logs.some((m) => m.includes('vermogensdoel mislukt'))).toBe(true);
  });

  it('releaseOwner raakt alleen de eigenaar zelf', () => {
    const a = s.manager.requestControl('a', 'erg')!;
    s.manager.releaseOwner('andere', 'x');
    expect(a.active).toBe(true);
    s.manager.releaseOwner('a', 'x');
    expect(a.active).toBe(false);
  });

  it('releaseOwner kan veilig twee keer worden aangeroepen', () => {
    s.manager.requestControl('a', 'erg');
    s.manager.releaseOwner('a', 'x');
    expect(() => s.manager.releaseOwner('a', 'x')).not.toThrow();
    expect(s.adapter.commands.filter((c) => c.type === 'stop').length).toBe(1);
  });
});

describe('DeviceManager – veiligheid bij fouten, verbindingsverlies en afbreken', () => {
  it('verbindingsverlies geeft alle leases vrij en meldt het aan luisteraars', async () => {
    const s = setup();
    await s.manager.connect();
    const lease = s.manager.requestControl('a', 'erg')!;
    const onDc = vi.fn();
    s.manager.onDisconnect(onDc);
    s.adapter.forceDisconnect();
    expect(lease.active).toBe(false);
    expect(s.adapter.commands.at(-1)?.type).toBe('stop');
    expect(onDc).toHaveBeenCalledOnce();
    expect(s.manager.connection).toBe('disconnected');
  });

  it('de watchdog geeft een eigenaar vrij die niet meer reageert (touch blijft uit)', async () => {
    const s = setup({ watchdogMs: 3000 });
    await s.manager.connect();
    const lease = s.manager.requestControl('vast-spel', 'erg')!;
    s.clock.advance(3500);
    s.runWatchdog();
    expect(lease.active).toBe(false);
    expect(s.logs.some((m) => m.includes('watchdog'))).toBe(true);
  });

  it('de watchdog laat een eigenaar met regelmatige touch(es) met rust', async () => {
    const s = setup({ watchdogMs: 3000 });
    await s.manager.connect();
    const lease = s.manager.requestControl('actief', 'erg')!;
    for (let i = 0; i < 10; i++) {
      s.clock.advance(1000);
      s.manager.touch('actief');
      s.runWatchdog();
    }
    expect(lease.active).toBe(true);
  });

  it('een kapotte safeStop mag het systeem niet laten crashen', async () => {
    const s = setup();
    await s.manager.connect();
    const lease = s.manager.requestControl('a', 'erg')!;
    s.adapter.safeStop = () => { throw new Error('kapot'); };
    expect(() => lease.release()).not.toThrow();
    expect(lease.active).toBe(false);
    expect(s.logs.some((m) => m.includes('safeStop mislukte'))).toBe(true);
  });

  it('abandonAll (tab verborgen) geeft alles vrij maar verbreekt de verbinding NIET', async () => {
    const s = setup();
    await s.manager.connect();
    const lease = s.manager.requestControl('a', 'erg')!;
    s.manager.abandonAll();
    expect(lease.active).toBe(false);
    expect(s.manager.connection).toBe('connected');
  });

  it('de verbinding blijft bestaan terwijl spellen wisselen (geen lease nodig om verbonden te blijven)', async () => {
    const s = setup();
    await s.manager.connect();
    s.manager.requestControl('spel-1', 'erg')!.release();
    s.manager.requestControl('spel-2', 'erg')!.release();
    expect(s.manager.connection).toBe('connected');
    expect(s.manager.snapshot().power).toBeNull(); // geen meting gestuurd: null is correct, niet "verbroken"
  });

  it('dispose geeft alles vrij en stopt de watchdog', async () => {
    const s = setup();
    await s.manager.connect();
    const lease = s.manager.requestControl('a', 'erg')!;
    s.manager.dispose();
    expect(lease.active).toBe(false);
    await expect(() => s.manager.connect()).rejects.toThrow();
  });
});
