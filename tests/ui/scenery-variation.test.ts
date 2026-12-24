import { describe, expect, it } from 'vitest';
import { streetBuildings, streetProps, prepareStreetTiles, visibleStreetTiles } from '../../src/ui/scenery-variation';

describe('Vluchten street variation', () => {
  const width = (id: number) => 80 + id * 3;
  const frame = (d: number) => visibleStreetTiles(streetProps, width, 100, d, 720);
  it('reuses prepared geometry without recalculating widths', () => {
    let calls = 0;
    const place = prepareStreetTiles(streetProps, id => { calls++; return width(id); }, 100);
    for (const d of [0, 100, -500, 123456]) expect(place(d, 720)).toEqual(frame(d));
    expect(calls).toBe(streetProps.length);
  });
  it('is deterministic, including after a large distance or a return to the start', () => {
    const start = frame(0);
    expect(frame(123456)).toEqual(frame(123456));
    expect(frame(0)).toEqual(start);
  });
  it('moves existing tiles in the original positive direction without changing their size', () => {
    const a = frame(100), b = frame(101);
    for (const tile of a.filter(t => t.x > 0 && t.x + t.width < 719)) {
      expect(b.some(t => t.id === tile.id && Math.abs(t.x - tile.x - 1) < 1e-8 && t.width === tile.width)).toBe(true);
    }
  });
  it('contains varied building order and open gaps, without overlapping tiles', () => {
    expect(streetBuildings.some((t,i) => i > 0 && t.id === streetBuildings[i-1]?.id)).toBe(true);
    expect(streetBuildings.some(t => (t.gapAfter ?? 0) > 0)).toBe(true);
    expect(streetProps.some(t => (t.gapAfter ?? 0) > 0)).toBe(true);
    for (let d = 0; d < 5000; d += 137) {
      const tiles = frame(d);
      tiles.slice(1).forEach((t,i) => expect(t.x + 1e-8).toBeGreaterThanOrEqual(tiles[i]!.x + tiles[i]!.width));
    }
  });
  it('wraps continuously and handles invalid dimensions', () => {
    const total = streetProps.reduce((sum,t) => sum + width(t.id) + (t.gapAfter ?? 0)*100,0);
    expect(frame(total)).toEqual(frame(0));
    expect(visibleStreetTiles(streetProps, () => 0, 100, 0, 720)).toEqual([]);
    expect(visibleStreetTiles([], width, 100, 0, 720)).toEqual([]);
  });
});
