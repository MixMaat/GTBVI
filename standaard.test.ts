// Standaardroutes (overgenomen uit v1): vier routes, stijging uit het routeprofiel.
import { describe, it, expect } from 'vitest';
import { STANDAARD_ROUTE_DEFS } from '../../src/services/routes/standaard-routes';
import { STANDAARD_ROUTES } from '../../src/services/routes/standaard';

describe('standaardroutes', () => {
  it('bevat de vier routes uit v1', () => {
    expect(STANDAARD_ROUTES.map((r) => r.name)).toEqual(['Vice Mountain', 'Chrome Wall', 'Ocean Crest', 'Coral Hills']);
    expect(STANDAARD_ROUTE_DEFS.length).toBe(4);
  });
  it('afstand is de som van de segmenten', () => {
    for (const d of STANDAARD_ROUTE_DEFS) {
      const src = STANDAARD_ROUTES.find((x) => x.id === d.id)!;
      expect(d.distanceM).toBe(src.segs.reduce((a, s) => a + s.len, 0));
    }
  });
  it('stijging is afgeleid van het routeprofiel en zo gemarkeerd (niet gemeten)', () => {
    for (const d of STANDAARD_ROUTE_DEFS) {
      expect(d.ascentBron).toBe('routeprofiel');
      expect(d.ascentM).not.toBeNull();
      expect(d.hoogteNotitie).toBeNull();
    }
  });
  it('maximale helling is de grootste segmenthelling', () => {
    const chrome = STANDAARD_ROUTES.find((x) => x.id === 'chrome')!;
    const def = STANDAARD_ROUTE_DEFS.find((x) => x.id === 'chrome')!;
    expect(def.maxGradePct).toBe(Math.max(...chrome.segs.map((s) => s.g)));
  });
  it('heeft een hoogteprofiel met oplopende afstanden', () => {
    for (const d of STANDAARD_ROUTE_DEFS) {
      expect(d.profile).not.toBeNull();
      const dd = d.profile!.d;
      expect(dd.every((v, i) => i === 0 || v > dd[i - 1]!)).toBe(true);
    }
  });
});
