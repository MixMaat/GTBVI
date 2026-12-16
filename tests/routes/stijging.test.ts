// Regressietests stijgingsberekening (variant D: uitvlakking ±25 m ≈ 50 m, drempel 3 m).
// Scenario's uit de simulatie. Vaste zaadwaarde, dus reproduceerbaar. Tolerantie is opgegeven per scenario.
import { describe, it, expect } from 'vitest';
import { parseGpx, STIJGING_VENSTER_M, STIJGING_DREMPEL_M } from '../../src/services/routes/gpx';

const LAT_PER_M = 1 / 111195;
const STAP = 5;                                  // elke 5 m een punt (zoals een GPS-track)

/** Deterministische pseudo-random (mulberry32), zodat ruis steeds hetzelfde is. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const ruis = (base: number[], amp: number, seed: number) => {
  const r = rng(seed);
  return base.map((b) => b + (r() * 2 - 1) * amp);
};

/** Bouwt een GPX met één punt per STAP meter langs de noord-zuid-as. */
function gpxVanHoogte(e: number[]): string {
  const pts = e.map((h, i) => `<trkpt lat="${(52 + i * STAP * LAT_PER_M).toFixed(9)}" lon="5"><ele>${h.toFixed(3)}</ele></trkpt>`).join('');
  return `<?xml version="1.0"?><gpx version="1.1"><trk><trkseg>${pts}</trkseg></trk></gpx>`;
}
function stijging(e: number[]) {
  const r = parseGpx(gpxVanHoogte(e), 'test.gpx');
  if (!r.ok) throw new Error('verwacht geldige GPX: ' + r.bericht);
  return r.route;
}

describe('instellingen variant D (besluit eigenaar)', () => {
  it('uitvlakvenster 50 m en stijgingsdrempel 3 m', () => {
    expect(STIJGING_VENSTER_M).toBe(50);
    expect(STIJGING_DREMPEL_M).toBe(3);
  });
});

describe('stijging per scenario (variant D)', () => {
  it('1. vlak zonder ruis: 0 m stijging en 0 m daling', () => {
    const r = stijging(new Array(400).fill(0));
    expect(r.ascentM).toBe(0);
    expect(r.descentM).toBe(0);
  });

  it('2. vlak met ±1 m ruis: vrijwel geen valse stijging', () => {
    const r = stijging(ruis(new Array(400).fill(0), 1, 11));
    expect(r.ascentM!).toBeLessThanOrEqual(3);
  });

  it('3. vlak met ±2 m ruis: beperkte valse stijging (simulatie: 2 m)', () => {
    const r = stijging(ruis(new Array(400).fill(0), 2, 12));
    expect(r.ascentM!).toBeLessThanOrEqual(6);
  });

  it('4. vlak met ±4 m ruis: beperkte valse stijging (simulatie: 13 m, grens 20)', () => {
    const r = stijging(ruis(new Array(400).fill(0), 4, 13));
    expect(r.ascentM!).toBeLessThanOrEqual(20);
  });

  it('5. lange heuvelachtige route (4 × 60 m over 8 km, ±2 m ruis): ~240 m, binnen 3 %', () => {
    const basis = Array.from({ length: 1600 }, (_, i) => 60 * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / 400)));
    const r = stijging(ruis(basis, 2, 15));
    expect(Math.abs(r.ascentM! - 240)).toBeLessThanOrEqual(8);
    expect(Math.abs(r.descentM! - 240)).toBeLessThanOrEqual(8);
  });

  it('6. tien korte steile klimmetjes (6 m over 40 m), ±1 m ruis: ~60 m, geen klimmetje weggevallen', () => {
    const basis: number[] = [];
    let h = 0;
    for (let k = 0; k < 10; k++) {
      for (let i = 0; i < 8; i++) { h += 6 / 8; basis.push(h); }
      for (let i = 0; i < 40; i++) basis.push(h);
    }
    const r = stijging(ruis(basis, 1, 16));
    expect(Math.abs(r.ascentM! - 60)).toBeLessThanOrEqual(4);
  });

  it('6b. één kort klimmetje van 6 m over 40 m blijft herkenbaar (≥ 5 m)', () => {
    const basis: number[] = [];
    for (let i = 0; i < 8; i++) basis.push((6 / 8) * (i + 1));
    for (let i = 0; i < 40; i++) basis.push(6);
    const r = stijging(basis);
    expect(r.ascentM!).toBeGreaterThanOrEqual(5);
  });

  it('7. geleidelijk op (60 m) en weer af (60 m), ±2 m ruis: ~60 m stijging én daling', () => {
    const up = Array.from({ length: 600 }, (_, i) => (60 * i) / 599);
    const down = Array.from({ length: 600 }, (_, i) => 60 * (1 - i / 599));
    const r = stijging(ruis([...up, ...down], 2, 17));
    expect(Math.abs(r.ascentM! - 60)).toBeLessThanOrEqual(5);
    expect(Math.abs(r.descentM! - 60)).toBeLessThanOrEqual(5);
  });

  it('8. zonder hoogtegegevens: geen stijging, geen daling, geen profiel, wel een notitie', () => {
    const zonder = `<?xml version="1.0"?><gpx><trk><trkseg>${
      Array.from({ length: 50 }, (_, i) => `<trkpt lat="${(52 + i * STAP * LAT_PER_M).toFixed(9)}" lon="5"></trkpt>`).join('')
    }</trkseg></trk></gpx>`;
    const r = parseGpx(zonder, 'geen.gpx');
    if (!r.ok) throw new Error('verwacht geldige GPX');
    expect(r.route.ascentM).toBeNull();
    expect(r.route.descentM).toBeNull();
    expect(r.route.profile).toBeNull();
    expect(r.route.geo).not.toBeNull();
    expect(r.route.hoogteNotitie).not.toBeNull();
  });
});

describe('drempel en dubbel tellen', () => {
  it('een stijging onder de drempel (2 m) telt niet als echte klim', () => {
    const r = stijging(Array.from({ length: 100 }, (_, i) => (2 * i) / 99));
    expect(r.ascentM!).toBeLessThanOrEqual(3);
  });

  it('een lineaire stijging van 20 m wordt exact 20 m (puntspiegel aan de randen)', () => {
    const r = stijging(Array.from({ length: 81 }, (_, i) => i * 0.25));
    expect(r.ascentM).toBe(20);
    expect(r.descentM).toBe(0);
  });

  it('op-neer-op: dezelfde hoogte wordt niet dubbel geteld; scherpe keerpunten worden bekend afgerond', () => {
    // 20 m op, 20 m af, 20 m op. Werkelijk: 40 m stijging, 20 m daling.
    // Bekende beperking: uitvlakking rondt scherpe keerpunten af (verlies ≈ 5 m per keerpunt). Daarom een bandbreedte.
    const e = [...Array.from({ length: 41 }, (_, i) => i * 0.5), ...Array.from({ length: 40 }, (_, i) => 20 - i * 0.5), ...Array.from({ length: 41 }, (_, i) => i * 0.5)];
    const r = stijging(e);
    expect(r.ascentM!).toBeLessThanOrEqual(40);        // nooit dubbel geteld
    expect(r.ascentM!).toBeGreaterThanOrEqual(33);     // verlies door keerpunten blijft beperkt
    expect(r.descentM!).toBeLessThanOrEqual(20);
    expect(r.descentM!).toBeGreaterThanOrEqual(14);
  });
});

describe('oorspronkelijke hoogte blijft behouden (profiel niet uitgevlakt)', () => {
  it('het hoogteprofiel bevat de ruis nog; alleen de berekening van de stijging is uitgevlakt', () => {
    const r = stijging(ruis(new Array(400).fill(0), 3, 21));
    const e = r.profile!.e;
    const bereik = Math.max(...e) - Math.min(...e);
    expect(bereik).toBeGreaterThan(1);        // ruis is zichtbaar in het profiel
  });

  it('het eerste profielpunt is de werkelijke begin-hoogte (geen uitvlakking)', () => {
    const r = stijging(Array.from({ length: 81 }, (_, i) => 100 + i * 0.25));
    expect(r.profile!.e[0]).toBe(100);
  });
});
