// Zoekmodus: standaard FTMS-filter; terugval "alle apparaten" voor trainers die FTMS niet adverteren (bv. Zwift Ride).
import { describe, it, expect } from 'vitest';
import { FtmsAdapter } from '../../src/services/device/adapters/ftms';
import { FakeTrainer } from './fake-ble';
import { FakeTimers } from './timers';

function setup(trainer: FakeTrainer) {
  const timers = new FakeTimers();
  const adapter = new FtmsAdapter({ ble: trainer.layer(), clock: { now: () => timers.now() }, log: () => {}, timers, secureContext: true });
  return { adapter, timers };
}

describe('zoekmodus', () => {
  it('standaard zoekt de adapter alleen op FTMS (acceptAll = false)', async () => {
    const t = new FakeTrainer();
    const { adapter, timers } = setup(t);
    expect(adapter.discoveryMode).toBe('ftms');
    const p = adapter.connect(); await timers.advance(0); await p;
    expect(t.lastRequest).toEqual({ acceptAll: false });
  });

  it('terugval "alle apparaten": de zoekopdracht toont alle apparaten (acceptAll = true)', async () => {
    const t = new FakeTrainer();
    const { adapter, timers } = setup(t);
    adapter.setDiscovery('all');
    expect(adapter.discoveryMode).toBe('all');
    const p = adapter.connect(); await timers.advance(0); await p;
    expect(t.lastRequest).toEqual({ acceptAll: true });
    expect(adapter.state).toBe('connected');
  });

  it('terugval in de zoekopdracht verandert niets aan de verbinding (sensoren en besturing werken)', async () => {
    const t = new FakeTrainer({ name: 'Zwift Ride (test)' });
    const { adapter, timers } = setup(t);
    adapter.setDiscovery('all');
    const p = adapter.connect(); await timers.advance(0); await p;
    expect(adapter.controlAvailable).toBe(true);
  });
});
