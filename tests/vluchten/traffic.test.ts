import { describe, expect, it, vi } from 'vitest';
import { newTraffic, stepTraffic, trafficWidth, TRAFFIC_GAP } from '../../src/games/vluchten/traffic';
import { tekenVluchten } from '../../src/games/vluchten/render';
import { nieuweStatus } from '../../src/games/vluchten/model';
describe('civilian traffic', () => {
  it('moves independently, adds road movement, and freezes without elapsed time', () => {
    const s = newTraffic(); stepTraffic(s, 2, 0, 3, () => 0);
    const car = s.cars[0]!; const x = car.x;
    stepTraffic(s, .1, 0); expect(car.x).toBeGreaterThan(x);
    const angle = car.angle; const before = car.x;
    stepTraffic(s, 0, 100); expect(car.x).toBe(before); expect(car.angle).toBe(angle);
    stepTraffic(s, .1, 10); expect(car.x - before).toBeCloseTo(10 + 56 / 3.6 * 5 * .1);
  });
  it('prevents faster followers from overtaking even with multiple cars enabled', () => {
    const s = newTraffic();
    s.cars = [{kind: "civilianSuv", bottom: 290, x: 550, speedKmh: 10, desiredKmh: 10, angle: 0}, {kind: "civilianConvertible", bottom: 295, x: 100, speedKmh: 80, desiredKmh: 80, angle: 0}];
    for (let i = 0; i < 100; i++) {
      stepTraffic(s, .1, 2, 3);
      for (let j = 1; j < s.cars.length; j++) expect(s.cars[j-1]!.x - s.cars[j]!.x).toBeGreaterThanOrEqual((trafficWidth(s.cars[j-1]!) + trafficWidth(s.cars[j]!)) / 2 + TRAFFIC_GAP - 1e-8);
    }
  });
  it('cycles through all six models with stable lane offsets', () => {
    const s = newTraffic(); const kinds = new Set<string>();
    for (let i = 0; i < 6; i++) {
      s.cars = []; s.wait = 0; stepTraffic(s, .1, 0, 3, () => i / 6);
      const car = s.cars[0]!; kinds.add(car.kind); const bottom = car.bottom;
      stepTraffic(s, .1, 0); expect(car.bottom).toBe(bottom);
      expect(bottom).toBeGreaterThanOrEqual(284); expect(bottom).toBeLessThan(298);
    }
    expect(kinds.size).toBe(6);
  });
  it('never repeats a model across shuffle boundaries and varies spawn settings', () => {
    const s = newTraffic();
    let previous: string | undefined;
    for (let i = 0; i < 60; i++) {
      s.cars = []; s.wait = 0;
      stepTraffic(s, .1, 0, 2, () => i % 12 === 6 ? 0.999 : 0);
      const car = s.cars[0]!;
      expect(car.kind).not.toBe(previous); previous = car.kind;
      expect(car.desiredKmh).toBeGreaterThanOrEqual(56);
      expect(car.desiredKmh).toBeLessThan(124);
      expect(s.wait).toBeGreaterThanOrEqual(5);
      expect(s.wait).toBeLessThan(18);
      expect(s.spawnGap).toBeGreaterThanOrEqual(240);
      expect(s.spawnGap).toBeLessThan(720);
    }
  });
  it('skips fully offscreen traffic but draws partially visible cars', () => {
    const xs: number[] = [];
    const rc = { text: vi.fn(), circle: vi.fn(), rect: vi.fn(), sprite: (id: string, x: number) => { if (id === 'civilianSportcar') xs.push(x); return true; } };
    const cars = [-100, -80, 800, 810].map(x => ({kind: 'civilianSportcar' as const, bottom: 290, x, speedKmh: 35, desiredKmh: 35, angle: 1}));
    tekenVluchten(rc, nieuweStatus(), false, cars);
    expect(xs).toEqual([800, -80]);
  });
  it.each([false, true])('draws oncoming cars moving left, including mirrored wheels (training=%s)', training => {
    const traffic = newTraffic();
    stepTraffic(traffic, 2, 0, 2, () => 0);
    const car = traffic.cars[0]!;
    const frames: { x: number; bottom: number; left: boolean | undefined; angle: number | undefined }[] = [];
    const rc = { text: vi.fn(), circle: vi.fn(), rect: vi.fn(), sprite: (id: string, x: number, bottom: number, _h: number, left?: boolean, angle?: number) => {
      if (id === car.kind) frames.push({ x, bottom, left, angle });
      return true;
    } };
    const draw = () => tekenVluchten(rc, nieuweStatus(), false, traffic.cars, 0, training);
    draw(); expect(frames).toHaveLength(0); // enters from beyond the right edge
    stepTraffic(traffic, .1, 10); draw();
    const first = frames[0]!;
    expect(first.x).toBeGreaterThan(720);
    expect(first.left).toBe(true);
    expect(first.angle).toBe(car.angle);
    stepTraffic(traffic, .1, 10); draw();
    const second = frames[1]!;
    expect(second.x).toBeLessThan(first.x);
    expect(second.bottom).toBe(first.bottom);
    expect(second.left).toBe(true);
    expect(second.angle).toBe(car.angle);
    // Angles wrap at 2π: with doubled traffic speed the second frame
    // can have a smaller numeric angle while the wheel still rolls forward.
    const turn = 2 * Math.PI;
    const expectedRotation = car.speedKmh / 3.6 * .1 / .34;
    const forwardRotation = (second.angle! - first.angle! + turn) % turn;
    expect(expectedRotation).toBeGreaterThan(0);
    expect(expectedRotation).toBeLessThan(turn);
    expect(forwardRotation).toBeCloseTo(expectedRotation, 8);
    expect(second.angle!).toBeGreaterThanOrEqual(0);
    expect(second.angle!).toBeLessThan(turn);
    stepTraffic(traffic, 10, 1000);
    expect(traffic.cars).not.toContain(car); // exits beyond the left edge
  });
  it('draws traffic behind all pursuit units, only after countdown', () => {
    const ids: string[] = []; const s = nieuweStatus(); s.stars = 6; s.elapsed = 20;
    const rc = { text: vi.fn(), circle: vi.fn(), rect: vi.fn(), sprite: (id: string) => { ids.push(id); return true; } };
    const cars = [{kind: "civilianSportcar" as const, bottom: 290, x: 200, speedKmh: 35, desiredKmh: 35, angle: 1}];
    tekenVluchten(rc, s, true, cars); expect(ids).not.toContain('civilianSportcar');
    ids.length = 0; tekenVluchten(rc, s, false, cars);
    for (const id of ['fugitive', 'police', 'car', 'helicopter']) { expect(ids.indexOf(id)).toBeGreaterThan(ids.indexOf('civilianSportcar')); }
  });
});
