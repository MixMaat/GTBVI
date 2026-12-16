// Volledige keten: GameSession -> DeviceManager -> FtmsAdapter -> FakeTrainer. Geen hardware.
import { describe, it, expect } from 'vitest';
import { GameSession } from '../../src/core/session';
import { DeviceManager } from '../../src/services/device/manager';
import { FtmsAdapter } from '../../src/services/device/adapters/ftms';
import { SimulatorAdapter } from '../../src/services/device/adapters/simulator';
import type { GameInstance, GameModule } from '../../src/types/game';
import { FakeTrainer } from './fake-ble';
import { FakeTimers } from './timers';

function ergGame(opts: { throwOnUpdate?: boolean } = {}): GameModule {
  return {
    meta: { id: 'erg-test', title: 'T', icon: 'x', description: 'x', category: 'training', order: 1, kind: 'offline', requires: { control: 'erg' } },
    create(ctx): GameInstance {
      let lease: ReturnType<typeof ctx.device.requestControl> = null;
      return {
        prepare() {},
        start() { lease = ctx.device.requestControl('erg'); lease?.setTargetPower(200); },
        update() { if (opts.throwOnUpdate) throw new Error('spelfout'); lease?.touch(); },
        render() {}, hud: () => ({ fields: [] }), pause() {}, resume() {},
        stop: () => ({ gameId: 'erg-test', startedAt: 0, durationS: 1, metrics: [] }),
        dispose() { lease?.release(); },
      };
    },
  };
}

async function setup() {
  const trainer = new FakeTrainer();
  const timers = new FakeTimers();
  const logs: string[] = [];
  const adapter = new FtmsAdapter({ ble: trainer.layer(), clock: { now: () => timers.now() }, log: (_l, m) => logs.push(m), timers });
  const device = new DeviceManager({ adapter, clock: { now: () => timers.now() }, log: (_l, m) => logs.push(m), timers: { setInterval: () => 0, clearInterval: () => {} } });
  const connecting = device.connect();
  await timers.advance(0);
  await connecting;
  const session = (id: string) => new GameSession({ device, clock: { now: () => timers.now() }, log: (_l, m) => logs.push(m), sessionId: id });
  return { trainer, timers, adapter, device, logs, session };
}

describe('FTMS in de volledige keten', () => {
  it('spel krijgt de echte trainer (ERG) en het afsluiten stuurt de trainer naar stop', async () => {
    const { trainer, timers, session } = await setup();
    const s = session('s1');
    s.open(ergGame(), {});
    s.beginCountdown(timers.now()); s.tick();
    await timers.advance(0);
    expect(trainer.writes.some((w) => w[0] === 0x05 && w[1] === 0xc8)).toBe(true);   // 200 W
    s.finish('user');
    await timers.settle();
    expect(trainer.writes.at(-1)).toEqual([0x08, 0x01]);
  });

  it('een fout in het spel stopt de echte trainer toch veilig', async () => {
    const { trainer, timers, session } = await setup();
    const s = session('s1');
    s.open(ergGame({ throwOnUpdate: true }), {});
    s.beginCountdown(timers.now()); s.tick();
    await timers.advance(0);
    s.tick();                                                  // update gooit
    await timers.advance(0);
    expect(s.state).toBe('closed');
    expect(trainer.writes.at(-1)).toEqual([0x08, 0x01]);
  });

  it('onafgemaakte sessie (abandon) stopt de trainer', async () => {
    const { trainer, timers, session } = await setup();
    const s = session('s1');
    s.open(ergGame(), {});
    s.beginCountdown(timers.now()); s.tick();
    s.abandon();
    await timers.advance(0);
    expect(trainer.writes.at(-1)).toEqual([0x08, 0x01]);
  });

  it('trainer valt weg tijdens het spel: spel pauzeert, trainer krijgt geen commando meer', async () => {
    const { trainer, timers, session } = await setup();
    const s = session('s1');
    s.open(ergGame(), {});
    s.beginCountdown(timers.now()); s.tick();
    await timers.advance(0);
    const before = trainer.writes.length;
    trainer.drop();
    expect(s.state).toBe('paused');
    s.finish('disconnect');
    expect(s.state).toBe('closed');
    await timers.advance(0);
    // na het verlies mag er niets naar de trainer gestuurd worden door het spel
    expect(trainer.writes.slice(before).every((w) => w[0] !== 0x05)).toBe(true);
  });

  it('na afsluiten blijft de verbinding bestaan, en kan het volgende spel de trainer weer gebruiken', async () => {
    const { trainer, timers, device, session } = await setup();
    const s1 = session('s1');
    s1.open(ergGame(), {});
    s1.beginCountdown(timers.now()); s1.tick();
    await timers.settle();                       // de ERG-opdracht van s1 is verstuurd
    s1.finish('user');
    expect(device.connection).toBe('connected');
    await timers.settle();
    const s2 = session('s2');
    s2.open(ergGame(), {});
    s2.beginCountdown(timers.now()); s2.tick();
    await timers.settle();
    expect(trainer.writes.filter((w) => w[0] === 0x05).length).toBe(2);
    s2.finish('user');
  });

  it('de simulator en de FTMS-adapter zijn beide via dezelfde Device Manager te gebruiken', async () => {
    const sim = new SimulatorAdapter(() => 0);
    await sim.connect();
    const d = new DeviceManager({ adapter: sim, clock: { now: () => 0 }, log: () => {}, timers: { setInterval: () => 0, clearInterval: () => {} } });
    const lease = d.requestControl('x', 'erg');
    expect(lease).not.toBeNull();
    lease!.setTargetPower(120);
    expect(sim.commands.at(-1)).toEqual({ type: 'erg', value: 120 });
    d.dispose();
  });
});
