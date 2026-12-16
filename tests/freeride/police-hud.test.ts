// _polNear: interne HUD-doorgifte van de politie-nabijheid (0..1, max. 3 decimalen).
import { describe, it, expect, vi, afterEach } from 'vitest';
import { freeRideModule } from '../../src/games/free-ride/game';
import type { GameContext, GameInstance } from '../../src/types/game';

function game() {
  const ctx: GameContext = {
    gameId: 'free-ride',
    clock: { now: () => 0 },
    device: { snapshot: () => ({ power: 200, cadence: 90, speed: null }), requestControl: () => null },
    log: () => {},
  };
  const g: GameInstance = freeRideModule.create(ctx);
  g.prepare({ theme: 'kust', kg: 75, ftp: 200 });
  g.start(0);
  return g;
}

describe('_polNear in de HUD-data', () => {
  afterEach(() => { vi.restoreAllMocks(); });

  it('het veld bestaat, begint op 0 en heeft het sleutel-voorvoegsel "_"', () => {
    const g = game();
    const f = g.hud().fields.find((x) => x.key === '_polNear');
    expect(f).toBeDefined();
    expect(f!.value).toBe(0);
  });

  it('de waarde blijft binnen 0–1 en heeft maximaal drie decimalen, ook als er politie langs komt', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.1);     // altijd een politie-event (langs, van achteren)
    const g = game();
    let max = 0;
    for (let i = 0; i < 240; i++) {
      g.update(0.5, { power: 200, cadence: 90, speed: null });
      const v = g.hud().fields.find((x) => x.key === '_polNear')!.value as number;
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
      expect(Math.round(v * 1000) / 1000).toBe(v);     // maximaal 3 decimalen
      max = Math.max(max, v);
    }
    expect(max).toBeGreaterThan(0);                    // de politie komt echt dichterbij
  });

  it('het interne veld verandert de overige HUD-velden niet (de tegels blijven gelijk)', () => {
    const g = game();
    const keys = g.hud().fields.map((f) => f.key).filter((k) => !k.startsWith('_'));
    expect(keys).toEqual(['time', 'distance', 'speed', 'power', 'pctFtp', 'cadence', 'grade', 'gear', 'avgPower', 'maxPower', 'kj', 'wkg', 'heartRate']);
  });
});
