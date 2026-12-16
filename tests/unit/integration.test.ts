// Integratie: GameSession + DeviceManager + SimulatorAdapter, zonder hardware en zonder UI.
import { describe, it, expect } from 'vitest';
import { GameSession } from '../../src/core/session';
import { ManualClock } from '../../src/core/clock';
import { DeviceManager } from '../../src/services/device/manager';
import { SimulatorAdapter } from '../../src/services/device/adapters/simulator';
import type { GameModule, GameInstance } from '../../src/types/game';

function gameWithControl(opts: { throwOn?: 'update' } = {}): GameModule {
  return {
    meta: {
      id: 'testspel', title: 'T', icon: 'x', description: 'x', category: 'training', order: 1, kind: 'offline',
      requires: { control: 'erg' },
    },
    create(ctx): GameInstance {
      let lease: ReturnType<typeof ctx.device.requestControl> = null;
      return {
        prepare() {},
        start() { lease = ctx.device.requestControl('erg'); lease?.setTargetPower(200); },
        update() { if (opts.throwOn === 'update') throw new Error('spelfout'); lease?.touch(); },
        render() {},
        hud: () => ({ fields: [] }),
        pause() {}, resume() {},
        stop: () => ({ gameId: 'testspel', startedAt: 0, durationS: 1, metrics: [] }),
        dispose() { lease?.release(); },
      };
    },
  };
}

async function setup() {
  const clock = new ManualClock(0);
  const adapter = new SimulatorAdapter(() => clock.now());
  await adapter.connect();
  let tick: (() => void) | null = null;
  const dev = new DeviceManager({
    adapter, clock, log: () => {},
    timers: { setInterval: (fn) => { tick = fn; return 1; }, clearInterval: () => { tick = null; } },
  });
  await dev.connect();
  const logs: string[] = [];
  const newSession = (id: string) => new GameSession({ device: dev, clock, log: (_l, m) => logs.push(m), sessionId: id });
  return { clock, adapter, dev, newSession, logs, runWatchdog: () => tick?.() };
}

describe('integratie: sessie + trainer', () => {
  it('spel krijgt de trainer, en bij normaal afsluiten wordt die veilig vrijgegeven', async () => {
    const { adapter, dev, newSession, clock } = await setup();
    const s = newSession('s1');
    s.open(gameWithControl(), {});
    s.beginCountdown(1000); clock.set(1000); s.tick();
    expect(adapter.commands.some((c) => c.type === 'erg' && c.value === 200)).toBe(true);
    s.finish('user');
    expect(adapter.commands.at(-1)?.type).toBe('stop');
    expect(dev.requestControl('s2', 'erg')).not.toBeNull(); // trainer weer vrij
  });

  it('een fout in het spel geeft de trainer toch veilig vrij', async () => {
    const { adapter, newSession, clock } = await setup();
    const s = newSession('s1');
    s.open(gameWithControl({ throwOn: 'update' }), {});
    s.beginCountdown(1000); clock.set(1000); s.tick(); s.tick();
    expect(s.state).toBe('closed');
    expect(adapter.commands.at(-1)?.type).toBe('stop');
  });

  it('onafgemaakte sessie (abandon) geeft de trainer vrij zonder stop() van het spel', async () => {
    const { adapter, newSession, clock } = await setup();
    const s = newSession('s1');
    s.open(gameWithControl(), {});
    s.beginCountdown(1000); clock.set(1000); s.tick();
    s.abandon();
    expect(adapter.commands.at(-1)?.type).toBe('stop');
    expect(s.state).toBe('closed');
  });

  it('trainer valt weg tijdens een spel: het spel pauzeert, de trainer staat veilig', async () => {
    const { adapter, newSession, clock } = await setup();
    const s = newSession('s1');
    s.open(gameWithControl(), {});
    s.beginCountdown(1000); clock.set(1000); s.tick();
    adapter.forceDisconnect();
    expect(s.state).toBe('paused');
    expect(adapter.commands.at(-1)?.type).toBe('stop');
    s.finish('disconnect');
    expect(s.state).toBe('closed');
  });

  it('na afsluiten van één spel kan een volgend spel de trainer gebruiken (verbinding bleef bestaan)', async () => {
    const { adapter, newSession, clock, dev } = await setup();
    const s1 = newSession('s1');
    s1.open(gameWithControl(), {});
    s1.beginCountdown(1000); clock.set(1000); s1.tick();
    s1.finish('user');
    expect(dev.connection).toBe('connected');
    const s2 = newSession('s2');
    s2.open(gameWithControl(), {});
    s2.beginCountdown(clock.now()); s2.tick();
    expect(adapter.commands.filter((c) => c.type === 'erg').length).toBe(2);
    s2.finish('user');
  });

  it('watchdog ruimt de trainer op als het spel niet meer tikt', async () => {
    const { adapter, newSession, clock, runWatchdog } = await setup();
    const s = newSession('s1');
    s.open(gameWithControl(), {});
    s.beginCountdown(1000); clock.set(1000); s.tick();   // touch via de sessie
    clock.advance(10_000);                                // geen tick meer
    runWatchdog();
    expect(adapter.commands.at(-1)?.type).toBe('stop');
  });
});
