import { prijzen } from '../../src/games/sprint8/geld';
// Sprint 8: pure spelregels (v1.7.0). Fasen, doelen, score, titels, niveaugrenzen, SIM, cadanszones, startlijn.
import { describe, it, expect } from 'vitest';
import { Sprint8Sim, S8_DIF, S8_CFG, S8_TOT, doelW, zone, titel, gearRatio, simHelling, s8Intensiteit } from '../../src/games/sprint8/model';

describe('vaste waarden (v1)', () => {
  it('moeilijkheidsgraden: acht waarden per graad, lineair', () => {
    expect(S8_DIF.rustig[0]).toBe(130);
    expect(S8_DIF.rustig[7]).toBe(150);
    expect(S8_DIF.normaal[0]).toBe(150);
    expect(S8_DIF.normaal[7]).toBe(185);
    expect(S8_DIF.uitdagend[0]).toBe(185);
    expect(S8_DIF.uitdagend[7]).toBe(265);
  });
  it('fasetijden: warming-up 150, sprint 30, herstel 90, cooling-down 150; totaal 1170 s', () => {
    expect(S8_CFG.warm).toBe(150);
    expect(S8_CFG.sprint).toBe(30);
    expect(S8_CFG.rest).toBe(90);
    expect(S8_CFG.cool).toBe(150);
    expect(S8_TOT).toBe(1170);
    expect(150 + 8 * 30 + 7 * 90 + 150).toBe(S8_TOT);
  });
});

describe('doelvermogen', () => {
  it('sprint: FTP × (DIF[k−1] + 5·niveau) / 100', () => {
    expect(doelW('sprint', 1, 'normaal', 0, 200)).toBe(300);          // 200 × 150 / 100
    expect(doelW('sprint', 8, 'uitdagend', 0, 200)).toBe(530);        // 200 × 265 / 100
    expect(doelW('sprint', 1, 'normaal', 4, 200)).toBe(340);          // +4 × 5 = +20 procentpunten
  });
  it('rust en cooling-down: 50 % FTP; warming-up: 57 % FTP', () => {
    expect(doelW('rest', 2, 'normaal', 0, 200)).toBe(100);
    expect(doelW('cool', 8, 'normaal', 0, 200)).toBe(100);
    expect(doelW('warm', 0, 'normaal', 0, 200)).toBe(114);
  });
  it('niveau loopt van −4 tot +4 (begrensd in de simulatie)', () => {
    const s = new Sprint8Sim('normaal', 200, true);
    for (let i = 0; i < 10; i++) s.verlaagNiveau(1);
    expect(s.lvl).toBe(4);
    for (let i = 0; i < 20; i++) s.verlaagNiveau(-1);
    expect(s.lvl).toBe(-4);
  });
});

describe('geld en titels', () => {
  it('prijzen en gelijkspel', () => {
    expect(prijzen(6,100,95).tegen).toBe(1200);
    expect(prijzen(6,100,100).score).toBe(1600);
    expect(prijzen(6,0,0).score).toBe(0);
    expect(prijzen(6,100,80).tegen).toBe(0);
    expect(titel(12780)).toBe('Vice City Champion');
  });
});

describe('versnelling en SIM (v1)', () => {
  it('gearRatio = 0.9 + 0.07·(gear || 6); standaard zonder gear is 6', () => {
    expect(gearRatio(undefined)).toBeCloseTo(1.32, 9);
    expect(gearRatio(12)).toBeCloseTo(1.74, 9);
  });
  it('SIM-helling: (gear − 12)·0.35, begrensd op −10…+15', () => {
    expect(simHelling(12)).toBe(0);
    expect(simHelling(24)).toBeCloseTo(4.2, 9);
    expect(simHelling(60)).toBe(15);
    expect(simHelling(-40)).toBe(-10);
  });
});

describe('cadanszones (ondergrens)', () => {
  it('sprint 95; rust 75; cooling-down 80; warming-up en voorbereiding 95', () => {
    expect(zone('sprint')[0]).toBe(95);
    expect(zone('rest')[0]).toBe(75);
    expect(zone('cool')[0]).toBe(80);
    expect(zone('warm')[0]).toBe(85);
    expect(zone('prep')[0]).toBe(85);
  });
});

describe('muziekintensiteit (v1)', () => {
  it('sprint: .85 + .15·min(1, vermogen/doel); rust .25; overig .10', () => {
    expect(s8Intensiteit('sprint', 300, 300)).toBeCloseTo(1, 9);
    expect(s8Intensiteit('sprint', 0, 300)).toBeCloseTo(0.85, 9);
    expect(s8Intensiteit('rest', 0, 300)).toBe(0.25);
    expect(s8Intensiteit('warm', 0, 300)).toBe(0.1);
  });
});

describe('fasen en overgangen (volledige run)', () => {
  it('een volledige run met het doelvermogen: acht sprints, daarna cooling-down, klaar na ~1170 s', () => {
    const s = new Sprint8Sim('normaal', 200, true);
    let tijd = 0;
    while (!s.done && tijd < 1300) {
      const doel = s.doel();
      s.stap(1, 100, s.fase === 'sprint' ? doel : (s.fase === 'rest' || s.fase === 'cool' ? doel : 0), undefined);
      tijd += 1;
    }
    expect(s.done).toBe(true);
    expect(s.res.length).toBe(8);
    expect(tijd).toBe(1170);
    
    // Exact geintegreerde tegenstanderprofielen: ronde 4 is een gelijkspel.
    expect(s.res.map(r => r.winnaar)).toEqual([
      'jij', 'jij', 'jij', 'gelijk',
      'tegenstander', 'tegenstander', 'tegenstander', 'tegenstander',
    ]);
    expect(s.res[3]!.afstand).toBe(s.res[3]!.tegenAfstand);
    expect(s.totalen().gehaald).toBe(3);
  });

  it('voldoende vermogen wint alle acht sprints zonder wijziging van trainingsdoelen', () => {
    const s = new Sprint8Sim('normaal', 200, true);
    for (let t = 0; t < 1300 && !s.done; t++) s.stap(1, 100, Math.ceil(s.doel() * 1.5), undefined);
    expect(s.done).toBe(true);
    expect(s.res.map(r => r.tg)).toEqual([300, 310, 320, 330, 340, 350, 360, 370]);
    expect(s.res.every(r => r.winnaar === 'jij')).toBe(true);
    expect(s.totalen().gehaald).toBe(8);
    expect(s.totalen().titel).toBe('Vice City Champion');
  });

  it('sprint start op de timer, onafhankelijk van cadans', () => {
    const s = new Sprint8Sim('normaal', 200, true);
    // warming-up tot de voorbereiding (t ≤ 10 s) bij cadans 60
    for (let i = 0; i < 141; i++) s.stap(1, 60, 0, undefined);
    expect(s.fase).toBe('prep');
    // cadans verhoogt de snelheid: de startlijn wordt eerder bereikt dan na 10 s
    let stappen = 0;
    while (s.fase === 'prep' && stappen < 20) { s.stap(1, 120, 0, undefined); stappen++; }
    expect(s.fase).toBe('sprint');
    expect(stappen).toBe(9);
  });

  it('een gewonnen sprint (gemiddeld ≥ doel) levert een gebeurtenis op', () => {
    const s = new Sprint8Sim('normaal', 200, true);
    for (let i = 0; i < 141; i++) s.stap(1, 100, 0, undefined);
    while (s.fase === 'prep') s.stap(1, 100, 0, undefined);
    let gewonnen = false;
    for (let i = 0; i < 31; i++) {
      const ev = s.stap(1, 100, s.doel()+1, undefined);
      if (ev.some((e) => e.kind === 'sprintGewonnen')) gewonnen = true;
    }
    expect(gewonnen).toBe(true);
    expect(s.gewonnen).toBe(1);
  });

  it('ERG-doel wordt alleen bij fasewissel en niveauwijziging doorgegeven', () => {
    const s = new Sprint8Sim('normaal', 200, true);
    expect(s.neemErgDoel()).toBeNull();             // warming-up: geen doel (v1)
    for (let i = 0; i < 141; i++) s.stap(1, 100, 0, undefined);
    expect(s.neemErgDoel()).toBe(s.doel());          // voorbereiding begint
    expect(s.neemErgDoel()).toBeNull();              // daarna niet opnieuw
    s.verlaagNiveau(1);
    expect(s.neemErgDoel()).not.toBeNull();          // niveau gewijzigd
  });
});
