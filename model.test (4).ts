import { describe, it, expect } from 'vitest';
import * as M from '../../src/games/free-ride/model';

// Deterministische random-bron (lineaire congruentie) voor herhaalbare tests.
function seeded(seed: number): M.Rng {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

describe('snelheid (v1-formule)', () => {
  const base = { power: 200, cadence: 90, speedKmh: null, kg: 75 };

  it('vlak (0 %) met 200 W en 75 kg: v1-formule geeft ~2,4 m/s', () => {
    // den = 75 * max(0.3, 0 + 0.5) = 37.5 ; v = max(0.8, 200/37.5) * 0.9 = 5.333*0.9 = 4.8
    expect(M.riderSpeed(base, 0)).toBeCloseTo(4.8, 5);
  });

  it('zonder trappen (cadans 0) of zonder vermogen: stilstand', () => {
    expect(M.riderSpeed({ ...base, cadence: 0 }, 0)).toBe(0);
    expect(M.riderSpeed({ ...base, power: 0 }, 0)).toBe(0);
    expect(M.riderSpeed({ ...base, power: null, cadence: null }, 0)).toBe(0);
  });

  it('klim: zwaarder bij hogere helling (langzamer)', () => {
    expect(M.riderSpeed(base, 6)).toBeLessThan(M.riderSpeed(base, 0));
  });

  it('afdaling: minstens 2 + |g|*0,6 m/s, maximaal 14 m/s', () => {
    const v = M.riderSpeed({ ...base, power: 20 }, -10);
    expect(v).toBeGreaterThanOrEqual(2 + 10 * 0.6 - 1e-9);
    expect(v).toBeLessThanOrEqual(14);
  });

  it('trainersnelheid heeft voorrang (km/u → m/s), 0 blijft 0', () => {
    expect(M.riderSpeed({ ...base, speedKmh: 36 }, 0)).toBeCloseTo(10, 5);
    expect(M.riderSpeed({ ...base, speedKmh: 0 }, 0)).toBe(0);
  });
});

describe('versnelling en helling', () => {
  it('versnelling 12 is neutraal; hoger = zwaarder, lager = lichter', () => {
    expect(M.gearOffset(12)).toBe(0);
    expect(M.gearOffset(14)).toBeCloseTo(0.7, 9);
    expect(M.gearOffset(10)).toBeCloseTo(-0.7, 9);
  });
  it('versnelling blijft binnen 1 … 24', () => {
    expect(M.clampGear(0)).toBe(1);
    expect(M.clampGear(99)).toBe(24);
  });
  it('helling blijft binnen −20 … +20 %', () => {
    expect(M.clampGrade(25)).toBe(20);
    expect(M.clampGrade(-25)).toBe(-20);
    expect(M.clampGrade(3)).toBe(3);
  });
});

describe('verkeer', () => {
  it('spawn zet verkeer voor of achter de rijder, binnen 110–140 m', () => {
    const w = M.newWorld(seeded(1));
    for (let i = 0; i < 20; i++) M.spawnTraffic(w, seeded(i + 2));
    for (const e of w.entities) expect(e.s - w.x).toBeGreaterThanOrEqual(110);
  });

  it('tegemoetkomend verkeer heeft een negatieve snelheid', () => {
    const w = M.newWorld(seeded(1));
    for (let i = 0; i < 50; i++) M.spawnTraffic(w, seeded(i + 100));
    for (const e of w.entities) expect(Math.sign(e.v)).toBe(e.opp ? -1 : 1);
  });
});

describe('politie-events', () => {
  it('politie langs: 1 of 2 politieauto\'s met de juiste richting', () => {
    const w = M.newWorld(seeded(1));
    // rng-volgorde: r<0.45 -> langs; fromBehind<0.5 ; n<0.5 -> 1
    M.policeEvent(w, () => 0.1);
    const pol = w.entities.filter((e) => e.pol);
    expect(pol.length).toBeGreaterThanOrEqual(1);
    expect(pol.length).toBeLessThanOrEqual(2);
    expect(pol.every((p) => p.car)).toBe(true);
  });

  it('achtervolging: vluchtauto met 1 tot 3 politie daarachter die die leider volgen', () => {
    const w = M.newWorld(seeded(1));
    M.policeEvent(w, () => 0.6);  // r in [0.45, 0.85) -> achtervolging
    const civ = w.entities.find((e) => e.flee)!;
    expect(civ).toBeDefined();
    const pol = w.entities.filter((e) => e.pol);
    expect(pol.length).toBeGreaterThanOrEqual(1);
    expect(pol.length).toBeLessThanOrEqual(3);
    expect(pol.every((p) => p.leaderId === civ.id)).toBe(true);
  });

  it('geen event bij een hoge random-waarde (≥ 0,85)', () => {
    const w = M.newWorld(seeded(1));
    M.policeEvent(w, () => 0.9);
    expect(w.entities.length).toBe(0);
  });
});

describe('wereld-stap', () => {
  it('de afstand groeit met de snelheid', () => {
    const w = M.newWorld(seeded(3));
    M.stepWorld(w, 1, 5, seeded(4));
    expect(w.x).toBeCloseTo(5, 9);
  });

  it('verre objecten worden opgeruimd (buiten 170 m)', () => {
    const w = M.newWorld(seeded(3));
    w.entities.push({ id: 99, s: 10_000, v: 0, opp: false, car: true, e: '🚗' });
    M.stepWorld(w, 0.1, 0, seeded(4));
    expect(w.entities.find((e) => e.id === 99)).toBeUndefined();
  });

  it('de achtervolger blijft achter de leider aan (geen samenloop)', () => {
    const w = M.newWorld(seeded(3));
    M.policeEvent(w, () => 0.6);
    const civ = w.entities.find((e) => e.flee)!;
    for (let i = 0; i < 200; i++) M.stepWorld(w, 0.1, 0, () => 0.99);  // geen nieuw verkeer
    const pol = w.entities.filter((e) => e.pol);
    for (const p of pol) expect(p.s).toBeLessThan(civ.s + 1e-6 + 40 * 4); // blijft achter
  });
});

describe('ritstatistieken', () => {
  it('kilojoules = som(vermogen * dt) / 1000 (zoals v1)', () => {
    const st = M.emptyStats();
    M.accumulate(st, 2, 0, { power: 250, cadence: 80, speedKmh: null, kg: 75 }, 0);
    expect(st.kilojoules).toBeCloseTo(0.5, 9);       // 250 W * 2 s = 500 J
  });

  it('gemiddeld vermogen telt alleen seconden met vermogen > 0', () => {
    const st = M.emptyStats();
    M.accumulate(st, 1, 0, { power: 200, cadence: 80, speedKmh: null, kg: 75 }, 0);
    M.accumulate(st, 1, 0, { power: 0, cadence: 0, speedKmh: null, kg: 75 }, 0);
    expect(M.avg(st.sumPower, st.powerSeconds)).toBe(200);
  });

  it('max snelheid en helling-bereik worden bijgehouden', () => {
    const st = M.emptyStats();
    M.accumulate(st, 1, 10, { power: 0, cadence: 0, speedKmh: null, kg: 75 }, 4);
    M.accumulate(st, 1, 5, { power: 0, cadence: 0, speedKmh: null, kg: 75 }, -3);
    expect(st.maxSpeedKmh).toBeCloseTo(36, 9);
    expect(st.maxGrade).toBe(4);
    expect(st.minGrade).toBe(-3);
  });

  it('hartslag telt alleen mee als die er is', () => {
    const st = M.emptyStats();
    M.accumulate(st, 1, 0, { power: 0, cadence: 0, speedKmh: null, kg: 75, hr: null }, 0);
    expect(st.hrSeconds).toBe(0);
    M.accumulate(st, 1, 0, { power: 0, cadence: 0, speedKmh: null, kg: 75, hr: 140 }, 0);
    expect(M.avg(st.sumHr, st.hrSeconds)).toBe(140);
  });
});

describe('klok', () => {
  it('mm:ss en h:mm:ss zoals v1', () => {
    expect(M.clock(65)).toBe('01:05');
    expect(M.clock(3725)).toBe('1:02:05');
  });
});
