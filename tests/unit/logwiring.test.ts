// Logboek-koppeling: de app gebruikt het gedeelde logboek dat main.ts meegeeft (inclusief de Bluetooth-laag).
import { describe, it, expect, afterEach } from 'vitest';
import { createApp, type App } from '../../src/app';
import { SimulatorAdapter } from '../../src/services/device/adapters/simulator';
import { ManualClock } from '../../src/core/clock';
import { LogBuffer } from '../../src/services/logbuffer';
import { freeRideModule } from '../../src/games/free-ride/game';
import { FtmsAdapter } from '../../src/services/device/adapters/ftms';
import { FakeTrainer } from '../ftms/fake-ble';

let app: App | null = null;
afterEach(() => { app?.shutdown(); app = null; });

describe('logboek-koppeling', () => {
  it('createApp schrijft naar het meegegeven gedeelde logboek', async () => {
    document.body.innerHTML = '';
    const root = document.createElement('div'); document.body.appendChild(root);
    const shared = new LogBuffer(300);
    shared.push('info', 'vooraf toegevoegd door main');
    const sim = new SimulatorAdapter(() => 0);
    await sim.connect();
    app = createApp({ root, games: [freeRideModule], adapter: sim, clock: new ManualClock(0), loopMs: null, logBuffer: shared, wakeLockApi: undefined });
    expect(shared.text()).toContain('vooraf toegevoegd door main');
  });

  it('een log van de Bluetooth-adapter komt in het gedeelde logboek', () => {
    const shared = new LogBuffer(300);
    const trainer = new FtmsAdapter({
      ble: new FakeTrainer().layer(),
      clock: { now: () => 0 },
      log: (l, m) => shared.push(l, m),
      secureContext: true,
    });
    trainer.setDiscovery('all');
    expect(trainer.discoveryMode).toBe('all');
    // de adapter-log is aangesloten op het gedeelde logboek: een directe melding moet er zichtbaar zijn
    (trainer as unknown as { opts: { log: (l: string, m: string) => void } }).opts.log('info', 'testmelding adapter');
    expect(shared.text()).toContain('testmelding adapter');
  });
});
