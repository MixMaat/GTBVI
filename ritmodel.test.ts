// ROUTE RIJDEN – rekenregels (Fase C): snelheid (klimSpeed), helling, filter, versnelling, grenzen.
import { describe, it, expect } from 'vitest';
import { klimSpeed, versnellingOffset, begrensSim, filterHelling, routeHellingOp, SIM_MAX, SIM_MIN } from '../../src/services/routes/ritmodel';
import { STANDAARD_ROUTE_DEFS } from '../../src/services/routes/standaard-routes';
import { parseGpx } from '../../src/services/routes/gpx';

describe('snelheid (klimSpeed, v1)', () => {
  it('vlak: p=200 W, 75 kg → 4,8 m/s (handberekend)', () => {
    expect(klimSpeed({ speedKmh: null, power: 200, cadence: 90, kg: 75 }, 0)).toBeCloseTo(4.8, 6);
  });
  it('helling 5 %: lagere snelheid (≈ 2,42 m/s)', () => {
    expect(klimSpeed({ speedKmh: null, power: 200, cadence: 90, kg: 75 }, 5)).toBeCloseTo(2.4229, 3);
  });
  it('afdaling −5 %: minimaal 2 + 5 × 0,6 = 5 m/s', () => {
    expect(klimSpeed({ speedKmh: null, power: 200, cadence: 90, kg: 75 }, -5)).toBeCloseTo(5, 6);
  });
  it('zonder vermogen of cadans: stilstand', () => {
    expect(klimSpeed({ speedKmh: null, power: 0, cadence: 90, kg: 75 }, 0)).toBe(0);
    expect(klimSpeed({ speedKmh: null, power: 200, cadence: 0, kg: 75 }, 0)).toBe(0);
  });
  it('echte snelheid van de trainer wint (36 km/u = 10 m/s)', () => {
    expect(klimSpeed({ speedKmh: 36, power: 200, cadence: 90, kg: 75 }, 5)).toBeCloseTo(10, 6);
  });
});

describe('versnelling en grenzen', () => {
  it('versnelling 12 = geen offset; 24 = +4,2; 1 = −3,85 (v1: (gear − 12) × 0,35)', () => {
    expect(versnellingOffset(12)).toBe(0);
    expect(versnellingOffset(24)).toBeCloseTo(4.2, 9);
    expect(versnellingOffset(1)).toBeCloseTo(-3.85, 9);
  });
  it('de SIM-grens is −20 % tot +20 %; buiten de grens wordt begrensd', () => {
    expect(SIM_MAX).toBe(20);
    expect(SIM_MIN).toBe(-20);
    expect(begrensSim(25)).toBe(20);
    expect(begrensSim(-25)).toBe(-20);
    expect(begrensSim(7.5)).toBe(7.5);
  });
});

describe('helling-filter (max. 0,5 %-punt per seconde)', () => {
  it('in 1 s van 0 naar 10 % gaat 0,5 %-punt', () => {
    expect(filterHelling(0, 10, 1)).toBeCloseTo(0.5, 9);
  });
  it('in 0,2 s gaat maximaal 0,1 %-punt', () => {
    expect(filterHelling(0, 10, 0.2)).toBeCloseTo(0.1, 9);
  });
  it('dichtbij het doel: geen overshoot', () => {
    expect(filterHelling(9.9, 10, 1)).toBeCloseTo(10, 9);
  });
});

describe('routehelling op positie', () => {
  it('standaardroute: midden van het eerste segment geeft de segmenthelling', () => {
    const r = STANDAARD_ROUTE_DEFS[0]!;
    const seg = (r as unknown as { segs?: { len: number; g: number }[] }).segs;
    // profiel is afgeleid van de segmenten; het eerste segment heeft een bekende helling
    const x = (seg ? seg[0]!.len : 500) / 2;
    const g = routeHellingOp(r, x);
    expect(g).not.toBeNull();
    expect(Math.abs((g ?? 0) - (seg ? seg[0]!.g : 0))).toBeLessThan(0.6);
  });
  it('GPX-route met lineaire stijging van 20 m over 400 m: 5 % in het midden', () => {
    const LAT = 1 / 111195;
    const pts = Array.from({ length: 81 }, (_, i) => `<trkpt lat="${(52 + i * 5 * LAT).toFixed(9)}" lon="5"><ele>${i * 0.25}</ele></trkpt>`).join('');
    const r = parseGpx(`<?xml version="1.0"?><gpx><trk><trkseg>${pts}</trkseg></trk></gpx>`, 'h.gpx');
    if (!r.ok) throw new Error('verwacht ok');
    expect(Math.abs((routeHellingOp(r.route, 200) ?? 0) - 5)).toBeLessThan(0.3);
  });
  it('route zonder hoogteprofiel: geen helling bekend (null, nooit verzinnen)', () => {
    const r = STANDAARD_ROUTE_DEFS[0]!;
    expect(routeHellingOp({ ...r, profile: null }, 100)).toBeNull();
  });
});

import { klimIntensiteit } from '../../src/services/routes/ritmodel';
describe('geluidsintensiteit Klimmen/Eigen Route (v1: MI = .2 + .08·klimGrade)', () => {
  it('vlak (0 %) geeft 0,2; 5 % geeft 0,6', () => {
    expect(klimIntensiteit(0)).toBeCloseTo(0.2, 9);
    expect(klimIntensiteit(5)).toBeCloseTo(0.6, 9);
  });
  it('begrensd op 0 en 1 (de audio-engine verwacht 0–1)', () => {
    expect(klimIntensiteit(-10)).toBe(0);
    expect(klimIntensiteit(20)).toBe(1);
  });
});
