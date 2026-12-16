// Hartslagband (0x180D/0x2A37) met een nepband. Er is geen echte band getest.
import { describe, it, expect } from 'vitest';
import { parseHeartRate } from '../../src/services/device/hr/codec';
import { HeartRateSource } from '../../src/services/device/hr/hr-source';
import { DeviceManager } from '../../src/services/device/manager';
import { SimulatorAdapter } from '../../src/services/device/adapters/simulator';
import { ManualClock } from '../../src/core/clock';
import type { BleLayer } from '../../src/services/device/ftms/ble';

const dv = (b: number[]) => new DataView(Uint8Array.from(b).buffer);

/** Nepband: één hartslag-karakteristiek; emit() simuleert een meting. */
function fakeBand(opts: { mode?: 'ok' | 'notfound' | 'denied' | 'noservice' } = {}) {
  let listener: ((v: DataView) => void) | null = null;
  let disconnect: (() => void) | null = null;
  const band = {
    requested: [] as number[],
    emit: (bytes: number[]) => listener?.(dv(bytes)),
    drop: () => disconnect?.(),
  };
  const layer: BleLayer = {
    supported: true,
    async requestDevice(uuid) {
      band.requested.push(uuid);
      if (opts.mode === 'notfound') throw Object.assign(new Error('x'), { name: 'NotFoundError' });
      if (opts.mode === 'denied') throw Object.assign(new Error('x'), { name: 'NotAllowedError' });
      return {
        name: 'HRM (test)',
        gatt: {
          connected: true,
          async connect() {},
          disconnect() {},
          async service(u: number) {
            if (opts.mode === 'noservice' || u !== 0x180d) throw new Error('service niet gevonden');
            return { async characteristic(c: number) {
              if (c !== 0x2a37) throw new Error('karakteristiek niet gevonden');
              return { async startNotifications() {}, onValue(l: (v: DataView) => void) { listener = l; }, async writeWithResponse() {} };
            } };
          },
        },
        onDisconnected(l: () => void) { disconnect = l; },
      };
    },
  };
  return { layer, band };
}

describe('hartslagmeting (codec)', () => {
  it('uint8: flags 0 → bpm uit byte 1', () => { expect(parseHeartRate(dv([0x00, 142]))).toBe(142); });
  it('uint16: flags bit0 = 1 → bpm uit bytes 1–2 (little endian): 200 bpm = 0xC8 0x00', () => { expect(parseHeartRate(dv([0x01, 0xc8, 0x00]))).toBe(200); });
  it('uint16 buiten het bereik (300 bpm) wordt genegeerd', () => { expect(parseHeartRate(dv([0x01, 0x2c, 0x01]))).toBeNull(); });
  it('onlogische waarden (buiten 25–250) worden genegeerd', () => {
    expect(parseHeartRate(dv([0x00, 10]))).toBeNull();
    expect(parseHeartRate(dv([0x00, 251]))).toBeNull();
  });
  it('te korte meting geeft null', () => { expect(parseHeartRate(dv([0x00]))).toBeNull(); });
});

describe('hartslagband verbinden en meten', () => {
  it('verbindt, ontvangt metingen, en geeft de hartslag als die vers is', async () => {
    const clock = new ManualClock(0);
    const { layer, band } = fakeBand();
    const src = new HeartRateSource({ ble: layer, clock, log: () => {} });
    await src.connect();
    expect(src.state).toBe('connected');
    expect(band.requested).toEqual([0x180d]);
    band.emit([0x00, 137]);
    expect(src.value(clock.now())).toBe(137);
  });

  it('een oude meting telt niet meer (na 3 s geen hartslag)', async () => {
    const clock = new ManualClock(0);
    const { layer, band } = fakeBand();
    const src = new HeartRateSource({ ble: layer, clock, log: () => {} });
    await src.connect();
    band.emit([0x00, 120]);
    clock.advance(3500);
    expect(src.value(clock.now())).toBeNull();
  });

  it('geen band gekozen: duidelijke melding', async () => {
    const { layer } = fakeBand({ mode: 'notfound' });
    const src = new HeartRateSource({ ble: layer, clock: new ManualClock(0), log: () => {} });
    await expect(src.connect()).rejects.toThrow(/Geen hartslagband gevonden/);
    expect(src.state).toBe('error');
  });

  it('toestemming geweigerd: duidelijke melding', async () => {
    const { layer } = fakeBand({ mode: 'denied' });
    const src = new HeartRateSource({ ble: layer, clock: new ManualClock(0), log: () => {} });
    await expect(src.connect()).rejects.toThrow(/toestemming/);
  });

  it('band zonder hartslagdienst: foutmelding, geen crash', async () => {
    const { layer } = fakeBand({ mode: 'noservice' });
    const src = new HeartRateSource({ ble: layer, clock: new ManualClock(0), log: () => {} });
    await expect(src.connect()).rejects.toThrow(/mislukt/);
  });

  it('band valt weg: geen hartslag meer', async () => {
    const clock = new ManualClock(0);
    const { layer, band } = fakeBand();
    const src = new HeartRateSource({ ble: layer, clock, log: () => {} });
    await src.connect();
    band.emit([0x00, 130]);
    band.drop();
    expect(src.value(clock.now())).toBeNull();
    expect(src.state).toBe('disconnected');
  });
});

describe('Device Manager gebruikt de hartslagband', () => {
  it('met een verse bandmeting wint die van de trainer', async () => {
    const clock = new ManualClock(0);
    const sim = new SimulatorAdapter(() => clock.now());
    await sim.connect();
    const dm = new DeviceManager({ adapter: sim, clock, log: () => {}, timers: { setInterval: () => 0, clearInterval: () => {} } });
    const { layer, band } = fakeBand();
    const src = new HeartRateSource({ ble: layer, clock, log: () => {} });
    await src.connect();
    dm.attachHeartRate(src);
    sim.emit({ power: 200, cadence: 90, heartRate: 110 });
    band.emit([0x00, 155]);
    expect(dm.snapshot().heartRate).toBe(155);
    dm.dispose();
  });

  it('zonder band: de hartslag van de trainer blijft gelden', async () => {
    const clock = new ManualClock(0);
    const sim = new SimulatorAdapter(() => clock.now());
    await sim.connect();
    const dm = new DeviceManager({ adapter: sim, clock, log: () => {}, timers: { setInterval: () => 0, clearInterval: () => {} } });
    sim.emit({ power: 200, cadence: 90, heartRate: 110 });
    expect(dm.snapshot().heartRate).toBe(110);
    dm.dispose();
  });
});
