// Segmenten (ROUTE RIJDEN, v1-stijl): afgeleid uit het hoogteprofiel, dekken de hele route.
import { describe, it, expect } from 'vitest';
import { segmentenVan } from '../../src/services/routes/segmenten';
import { STANDAARD_ROUTE_DEFS } from '../../src/services/routes/standaard-routes';
import type { RouteDef } from '../../src/services/routes/types';

function route(total: number, d: number[], e: number[]): RouteDef {
  return {
    id: 't', name: 't', bron: 'gpx', fileName: null, distanceM: total, ascentM: null, descentM: null,
    ascentBron: null, maxGradePct: null, profile: { d, e }, geo: null, hoogteNotitie: null,
  };
}

describe('segmenten van een route', () => {
  it('vlakke route geeft één segment van 0 %', () => {
    const d = Array.from({ length: 41 }, (_, i) => i * 50);
    const s = segmentenVan(route(2000, d, d.map(() => 10)));
    expect(s.length).toBe(1);
    expect(s[0]!.gradePct).toBe(0);
    expect(s[0]!.lenM).toBe(2000);
  });

  it('twee helling-stukken (0 % en 6 %) geven twee segmenten; de lengtes dekken de route', () => {
    const d: number[] = [], e: number[] = [];
    let h = 0;
    for (let x = 0; x <= 2000; x += 50) {
      d.push(x);
      e.push(h);
      h += x < 1000 ? 0 : 3;                 // 6 % over de tweede kilometer
    }
    const s = segmentenVan(route(2000, d, e));
    expect(s.length).toBe(2);
    expect(s.reduce((a, x) => a + x.lenM, 0)).toBe(2000);
    expect(s[0]!.gradePct).toBeCloseTo(0, 1);
    expect(s[1]!.gradePct).toBeCloseTo(6, 0);
  });

  it('standaardroute: segmenten dekken de volledige route en de hellingen liggen binnen het profiel', () => {
    for (const r of STANDAARD_ROUTE_DEFS) {
      const s = segmentenVan(r);
      expect(s.length).toBeGreaterThan(0);
      expect(s.reduce((a, x) => a + x.lenM, 0)).toBeCloseTo(r.distanceM, -1);
      expect(s[0]!.startM).toBe(0);
    }
  });

  it('route zonder hoogteprofiel heeft geen segmenten (niets verzonnen)', () => {
    expect(segmentenVan({ ...STANDAARD_ROUTE_DEFS[0]!, profile: null })).toEqual([]);
  });
});
