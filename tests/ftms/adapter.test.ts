// FTMS-adapter tegen een nepbluetooth-laag (FakeTrainer) en deterministische timers.
import { describe, it, expect } from 'vitest';
import { FtmsAdapter } from '../../src/services/device/adapters/ftms';
import type { AdapterError, ConnectionState, RawSensors } from '../../src/services/device/adapters/adapter';
import { FakeTrainer } from './fake-ble';
import { FakeTimers } from './timers';

const SPEED_CAD_POWER = (speedX100: number, cadX2: number, power: number) =>
  [0x44, 0x00, speedX100 & 0xff, speedX100 >> 8, cadX2 & 0xff, cadX2 >> 8, power & 0xff, (power >> 8) & 0xff];

interface Rig {
  trainer: FakeTrainer;
  timers: FakeTimers;
  adapter: FtmsAdapter;
  states: ConnectionState[];
  errors: AdapterError[];
  sensors: RawSensors[];
  logs: string[];
}

function rig(opts: ConstructorParameters<typeof FakeTrainer>[0] = {}, adapterOpts: { maxConsecutiveTimeouts?: number } = {}): Rig {
  const trainer = new FakeTrainer(opts);
  const timers = new FakeTimers();
  const logs: string[] = [];
  const adapter = new FtmsAdapter({
    ble: trainer.layer(),
    clock: { now: () => timers.now() },
    log: (_l, m) => logs.push(m),
    timers,
    timeouts: { connectMs: 8000, commandMs: 2500, controlMs: 3000 },
    reconnect: { attempts: 3, baseMs: 500 },
    maxConsecutiveTimeouts: adapterOpts.maxConsecutiveTimeouts ?? 3,
  });
  const states: ConnectionState[] = [];
  const errors: AdapterError[] = [];
  const sensors: RawSensors[] = [];
  adapter.onConnection((s) => states.push(s));
  adapter.onError((e) => errors.push(e));
  adapter.onSensors((s) => sensors.push(s));
  return { trainer, timers, adapter, states, errors, sensors, logs };
}

/** Verbindt en laat de kleine async-stappen (microtasks) uitvoeren. */
async function connected(r: Rig): Promise<void> {
  const p = r.adapter.connect();
  await r.timers.advance(0);
  await p;
}

describe('FTMS – verbinden en sensoren', () => {
  it('verbindt: kiezer, GATT, service, IBD-notificaties, Control Point, control aanvragen', async () => {
    const r = rig();
    await connected(r);
    expect(r.adapter.state).toBe('connected');
    expect(r.adapter.controlAvailable).toBe(true);
    expect(r.trainer.writes[0]).toEqual([0x00]);                     // request control als eerste
    expect(r.states).toEqual(['scanning', 'connecting', 'connected']);
  });

  it('leest Indoor Bike Data en geeft die door met de tijd van de meting', async () => {
    const r = rig();
    await connected(r);
    r.timers.advance(0);
    r.trainer.sendIbd(SPEED_CAD_POWER(3100, 180, 250));
    expect(r.sensors.at(-1)).toMatchObject({ speed: 31, cadence: 90, power: 250 });
  });

  it('negeert een te kort of onlogisch frame zonder te crashen', async () => {
    const r = rig();
    await connected(r);
    r.trainer.sendIbd([0x44]);                                        // te kort
    r.trainer.sendIbd(SPEED_CAD_POWER(100, 100, 9000));              // vermogen onmogelijk hoog
    expect(r.sensors.length).toBe(0);
  });

  it('zonder Control Point: verbonden met alleen sensoren; ERG/SIM geeft een duidelijke fout', async () => {
    const r = rig({ hasControlPoint: false });
    await connected(r);
    expect(r.adapter.state).toBe('connected');
    expect(r.adapter.controlAvailable).toBe(false);
    expect(() => r.adapter.setTargetPower(100)).toThrow(/geen trainerbesturing/);
  });
});

describe('FTMS – trainerbesturing (ERG en SIM)', () => {
  it('ERG: eerst start, dan het vermogensdoel', async () => {
    const r = rig();
    await connected(r);
    r.adapter.setTargetPower(250);
    await r.timers.advance(0);
    expect(r.trainer.writes.slice(1)).toEqual([[0x07], [0x05, 0xfa, 0x00]]);
  });

  it('SIM: eerst start, dan de helling (3,5 %)', async () => {
    const r = rig();
    await connected(r);
    r.adapter.setSimulation(3.5);
    await r.timers.advance(0);
    expect(r.trainer.writes.slice(1)).toEqual([[0x07], [0x11, 0, 0, 0x5e, 0x01, 0x33, 0x33]]);
  });

  it('wachtrij: terwijl een opdracht loopt, telt alleen de laatste ERG-waarde', async () => {
    const r = rig();
    await connected(r);
    r.trainer.opts.controlReply = 'none';                             // trainer antwoordt niet meer
    r.adapter.setTargetPower(100);
    r.adapter.setTargetPower(200);
    r.adapter.setTargetPower(300);
    await r.timers.advance(0);
    expect(r.trainer.writes.at(-1)).toEqual([0x07]);                  // alleen start is verstuurd
    r.trainer.opts.controlReply = 'success';
    r.trainer.sendCpResponse(0x07, 0x01);                             // start bevestigd
    await r.timers.advance(0);
    expect(r.trainer.writes.at(-1)).toEqual([0x05, 0x2c, 0x01]);      // 300 W, niet 100 of 200
  });

  it('een geweigerde opdracht meldt een fout (control niet toegestaan verliest de besturing)', async () => {
    const r = rig();
    await connected(r);
    r.trainer.opts.controlReply = 'none';
    r.adapter.setTargetPower(200);
    await r.timers.advance(0);
    r.trainer.sendCpResponse(0x07, 0x05);                             // start geweigerd
    await r.timers.advance(0);
    expect(r.errors.at(-1)?.kind).toBe('refused');
    expect(r.adapter.controlAvailable).toBe(false);
  });
});

describe('FTMS – time-outs en schrijffouten', () => {
  it('geen antwoord binnen de tijd: fout met soort timeout', async () => {
    const r = rig();
    await connected(r);
    r.trainer.opts.controlReply = 'none';
    r.adapter.setTargetPower(200);
    await r.timers.advance(0);
    await r.timers.advance(2600);
    expect(r.errors.some((e) => e.kind === 'timeout')).toBe(true);
  });

  it('drie time-outs op rij: verbinding wordt als verloren behandeld en er wordt herverbonden', async () => {
    const r = rig();
    await connected(r);
    r.trainer.opts.controlReply = 'none';
    // elke ronde een nieuwe opdracht, zodat er telkens een time-out kan optreden
    for (let i = 0; i < 4; i++) {
      if (r.adapter.state !== 'connected') break;                    // na verlies: geen nieuwe opdrachten (correct)
      r.adapter.setTargetPower(200 + i);
      await r.timers.advance(0);
      await r.timers.advance(2600);
    }
    expect(r.errors.some((e) => e.kind === 'lost')).toBe(true);
    expect(r.adapter.state).toBe('reconnecting');
    expect(() => r.adapter.setTargetPower(100)).toThrow(/niet verbonden/);   // tijdens herverbinden geen opdrachten
  });

  it('schrijffout: fout wordt gemeld, de adapter blijft werken voor de volgende opdracht', async () => {
    const r = rig();
    await connected(r);
    r.trainer.failNextWrite = true;
    r.adapter.setTargetPower(150);
    await r.timers.advance(0);
    expect(r.errors.some((e) => e.kind === 'command' && e.message.includes('schrijven mislukt'))).toBe(true);
    r.adapter.setTargetPower(160);                                    // weer werkend
    await r.timers.advance(0);
    expect(r.trainer.writes.at(-1)).toEqual([0x05, 0xa0, 0x00]);
  });
});

describe('FTMS – veilige stand (safeStop)', () => {
  it('safeStop stuurt de stop-opdracht [0x08, 0x01]', async () => {
    const r = rig();
    await connected(r);
    r.adapter.setTargetPower(200);
    await r.timers.advance(0);
    r.adapter.safeStop();
    await r.timers.advance(0);
    expect(r.trainer.writes.at(-1)).toEqual([0x08, 0x01]);
  });

  it('safeStop gooit nooit, ook niet als de trainer niet verbonden is', () => {
    const r = rig();
    expect(() => r.adapter.safeStop()).not.toThrow();
  });

  it('safeStop haalt wachtende ERG-opdrachten weg: een latere opdracht overschrijft de stop niet', async () => {
    const r = rig();
    await connected(r);
    r.trainer.opts.controlReply = 'none';
    r.adapter.setTargetPower(200);                                    // start in flight, ERG wacht
    r.adapter.setTargetPower(250);
    r.adapter.safeStop();                                             // ERG weg, stop vooraan
    r.trainer.opts.controlReply = 'success';
    r.trainer.sendCpResponse(0x07, 0x01);                             // start klaar
    await r.timers.advance(0);
    expect(r.trainer.writes.at(-1)).toEqual([0x08, 0x01]);
    expect(r.trainer.writes.some((w) => w[0] === 0x05 && w[1] === 0xfa)).toBe(false);
  });
});

describe('FTMS – verbindingsfouten en opnieuw verbinden', () => {
  it('verbinding die niet tot stand komt: time-out, staat error, en een duidelijke fout', async () => {
    const r = rig({ connectMode: 'hang' });
    const p = r.adapter.connect();
    const check = expect(p).rejects.toThrow(/time-out bij verbinden/);   // handler eerst koppelen
    await r.timers.advance(8100);
    await check;
    expect(r.adapter.state).toBe('error');
  });

  it('verbinding geweigerd: staat error', async () => {
    const r = rig({ connectMode: 'fail' });
    await expect(r.adapter.connect()).rejects.toThrow(/verbinding geweigerd/);
    expect(r.adapter.state).toBe('error');
  });

  it('gebruiker annuleert de kiezer: geen fout-staat, duidelijke melding', async () => {
    const r = rig({ requestDeviceMode: 'cancel' });
    await expect(r.adapter.connect()).rejects.toThrow(/Geen trainer gekozen/);
    expect(r.adapter.state).toBe('disconnected');
  });

  it('Control Point weigert bij verbinden: verbinding mislukt (geen half verbonden staat)', async () => {
    const r = rig({ controlReply: 5 });
    await expect(r.adapter.connect()).rejects.toThrow(/weigerde/);
    expect(r.adapter.state).toBe('error');
  });

  it('verbindingsverlies: fout lost, staat reconnecting, en herverbinden lukt', async () => {
    const r = rig();
    await connected(r);
    r.trainer.drop();
    expect(r.errors.at(-1)?.kind).toBe('lost');
    expect(r.adapter.state).toBe('reconnecting');
    await r.timers.advance(600);                                      // eerste poging na 500 ms
    expect(r.adapter.state).toBe('connected');
    expect(r.trainer.writes.filter((w) => w[0] === 0x00).length).toBe(2); // control opnieuw aangevraagd
  });

  it('dubbele verbindingsmelding geeft maar één verlies-fout en één herverbindpoging', async () => {
    const r = rig();
    await connected(r);
    r.trainer.drop();
    r.trainer.drop();
    expect(r.errors.filter((e) => e.kind === 'lost').length).toBe(1);
    expect(r.timers.pending()).toBe(1);
  });

  it('herverbinden mislukt na alle pogingen: staat disconnected, geen eindeloze lus', async () => {
    const r = rig();
    await connected(r);
    r.trainer.drop();
    r.trainer.opts.connectMode = 'fail';
    await r.timers.advance(60_000);
    expect(r.adapter.state).toBe('disconnected');
    expect(r.trainer.connectCalls).toBe(1 + 3);                       // 1 oorspronkelijk + 3 pogingen
  });

  it('gebruiker verbreekt: eerst stop, dan verbreken, en daarna géén herverbinding', async () => {
    const r = rig();
    await connected(r);
    const p = r.adapter.disconnect();
    await r.timers.advance(0);
    await r.timers.advance(2600);
    await p;
    expect(r.trainer.writes.some((w) => w[0] === 0x08 && w[1] === 0x01)).toBe(true);
    expect(r.adapter.state).toBe('disconnected');
    expect(r.timers.pending()).toBe(0);
  });
});
