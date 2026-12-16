// Eis 1: een spel moet volledig offline kunnen functioneren wanneer multiplayer niet beschikbaar is.
import { describe, it, expect } from 'vitest';
import { GameSession } from '../../src/core/session';
import { ManualClock } from '../../src/core/clock';
import { validateModule } from '../../src/core/registry';
import { OFFLINE_MULTIPLAYER } from '../../src/services/multiplayer/types';
import type { GameModule } from '../../src/types/game';
import { DeviceManager } from '../../src/services/device/manager';
import { SimulatorAdapter } from '../../src/services/device/adapters/simulator';

const offlineGame: GameModule = {
  meta: { id: 'solo', title: 'Solo', icon: 'x', description: 'x', category: 'training', order: 1, kind: 'offline', requires: {} },
  create: () => ({
    prepare() {}, start() {}, update() {}, render() {},
    hud: () => ({ fields: [] }), pause() {}, resume() {},
    stop: () => ({ gameId: 'solo', startedAt: 0, durationS: 5, metrics: [] }),
    dispose() {},
  }),
};

describe('multiplayer is optioneel', () => {
  it('de offline-dienst geeft nooit een sessie', () => {
    expect(OFFLINE_MULTIPLAYER.status).toBe('offline');
    expect(OFFLINE_MULTIPLAYER.session()).toBeNull();
  });

  it('een offline spel volledig doorlopen zonder multiplayer', async () => {
    const clock = new ManualClock(0);
    const adapter = new SimulatorAdapter(() => clock.now());
    await adapter.connect();
    const dev = new DeviceManager({ adapter, clock, log: () => {}, timers: { setInterval: () => 0, clearInterval: () => {} } });
    await dev.connect();
    const s = new GameSession({ device: dev, clock, log: () => {}, sessionId: 'solo-1' });
    s.open(offlineGame, {});
    s.beginCountdown(1000); clock.set(1000); s.tick(); clock.advance(5000); s.tick();
    const res = s.finish('finished');
    expect(res?.gameId).toBe('solo');
    expect(s.state).toBe('closed');
  });

  it('een offline spel met multiplayer-eisen wordt door de validatie geweigerd', () => {
    const bad = { ...offlineGame, meta: { ...offlineGame.meta, requires: { multiplayer: { events: ['solo:x'], chatPresets: Array(6).fill({ emoji: 'a', text: 'b', side: 'l', label: 'c' }), minPlayers: 2 as const } } } } as GameModule;
    expect(validateModule('solo', bad).some((i) => i.message.includes('offline'))).toBe(true);
  });
});
