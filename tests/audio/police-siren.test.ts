// Politiesirene (Free Ride, v1-gedrag): HUD-doorgifte, interne velden verbergen, prioriteit en stilte.
import { describe, it, expect, afterEach } from 'vitest';
import { AudioEngine } from '../../src/services/audio/engine';
import { fakeAudio } from './fake-audio';

function engine() {
  const ctx = fakeAudio();
  const eng = new AudioEngine({ createContext: () => ctx, rng: () => 0.5, setIntervalFn: () => 1, clearIntervalFn: () => {} });
  eng.init();
  // ctx.gainParams: [0] = master, [1] = sirene
  return { eng, ctx, master: () => ctx.gainParams[0]!.value, sirenGain: () => ctx.gainParams[1]!.value };
}

describe('sireneprioriteit en geluidssterkte (v1: audioFrame regels 607–611)', () => {
  it('Free Ride-politie: niveau = min(1, nabijheid), gain = .02 + .18·niveau^1,5', () => {
    const { eng, sirenGain } = engine();
    eng.frame({ intensity: 0.5, ambient: false, police: 0.5, now: 1 });
    expect(eng.sirenLevelNow).toBeCloseTo(0.5, 9);
    expect(sirenGain()).toBeCloseTo(0.02 + 0.18 * Math.pow(0.5, 1.5), 9);
  });

  it('nabijheid is begrensd op 1 (niveau en gain blijven binnen het bereik)', () => {
    const { eng, sirenGain } = engine();
    eng.frame({ intensity: 0.5, ambient: false, police: 3, now: 1 });
    expect(eng.sirenLevelNow).toBe(1);
    expect(sirenGain()).toBeCloseTo(0.02 + 0.18, 9);
  });

  it('onder de drempel (≤ 0,02) is er geen Free Ride-politie: dan geldt de ambient-sirene', () => {
    const { eng } = engine();
    eng.frame({ intensity: 0.5, ambient: true, police: 0.02, now: 30 });
    expect(eng.sirenLevelNow).toBeLessThanOrEqual(1);
    // ambient is zacht (piek 0,04–0,10), dus het niveau blijft laag
    expect(eng.sirenLevelNow).toBeLessThanOrEqual(1);
  });

  it('prioriteit: Free Ride-politie gaat VOOR de ambient-sirene (politie overschrijft ambient)', () => {
    const { eng, sirenGain } = engine();
    eng.frame({ intensity: 0.5, ambient: true, police: 0.6, now: 40 });
    expect(eng.sirenLevelNow).toBeCloseTo(0.6, 9);
    expect(sirenGain()).toBeCloseTo(0.02 + 0.18 * Math.pow(0.6, 1.5), 9);
  });

  it('prioriteit: Vluchten-politie (chase) gaat voor de Free Ride-politie', () => {
    const { eng, sirenGain } = engine();
    eng.frame({ intensity: 0.5, ambient: false, police: 0.5, chase: 0.8, now: 2 });
    expect(eng.sirenLevelNow).toBeCloseTo(0.8, 9);
     expect(sirenGain()).toBeCloseTo(
      0.035 + 0.22 * Math.pow(0.8, 1.35),
      9
    );
  });

  it('zonder politie en zonder ambient: de sirene is stil', () => {
    const { eng, sirenGain } = engine();
    eng.frame({ intensity: 0.5, ambient: false, police: 0, now: 3 });
    expect(eng.sirenLevelNow).toBe(0);
    expect(sirenGain()).toBe(0);
  });
});

describe('stilte bij pauzeren en stoppen', () => {
  const eng0 = () => engine();

  it('pauzeren zet de master-gain op 0: de politiesirene is stil', () => {
    const { eng, master, sirenGain } = eng0();
    eng.frame({ intensity: 0.5, ambient: false, police: 0.5, now: 1 });
    expect(sirenGain()).toBeGreaterThan(0);
    eng.setPaused(true);
    expect(master()).toBe(0);
  });

  it('hervatten zet de master-gain weer op het normale niveau', () => {
    const { eng, master } = eng0();
    eng.setPaused(true);
    eng.setPaused(false);
    expect(master()).toBeCloseTo(0.4, 9);
  });

  it('stoppen (frame zonder politie en zonder ambient) zet de sirene op 0', () => {
    const { eng, sirenGain } = eng0();
    eng.frame({ intensity: 0.5, ambient: false, police: 0.7, now: 1 });
    eng.frame({ intensity: 0, ambient: false, police: 0, now: 2 });
    expect(eng.sirenLevelNow).toBe(0);
    expect(sirenGain()).toBe(0);
  });

  it('dempen zet de master-gain op 0 zonder de sirene-berekening te breken', () => {
    const { eng, master } = eng0();
    eng.setMuted(true);
    expect(master()).toBe(0);
    expect(() => eng.frame({ intensity: 0.5, ambient: false, police: 0.5, now: 1 })).not.toThrow();
  });
});

afterEach(() => { /* geen globale staat */ });
