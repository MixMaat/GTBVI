import { describe, it, expect } from 'vitest';
import { S8_WARM } from '../../src/games/sprint8/data';
import { PRIJZEN, prijzen } from '../../src/games/sprint8/geld';
import { S8_CFG, S8_PREP } from '../../src/games/sprint8/model';
describe('Sprint 8 speluitleg', () => {
  it('plant de uitleg in chronologische volgorde voor de eerste voorbereiding', () => {
    expect(S8_WARM.map(r=>r.t)).toEqual(S8_WARM.map(r=>r.t).sort((a,b)=>a-b));
    for (const t of [15,32,66,83,134]) expect(S8_WARM.some(r=>r.t===t && t<S8_CFG.warm-S8_PREP)).toBe(true);
  });
  it('behoudt de prijzen en de uitgelegde grenzen', () => {
    expect(PRIJZEN.reduce((a,b)=>a+b,0 as number)).toBe(14200);
    expect(prijzen(8,100,95).tegen).toBe(1800);
    expect(prijzen(8,100,80).tegen).toBe(0);
    expect(prijzen(8,100,100).score).toBe(2400);
  });
});

it('houdt warming-upregels onder 90 tekens en minimaal 7 seconden uiteen', () => {
  for (const [i,r] of S8_WARM.entries()) { expect(r.x.length).toBeLessThanOrEqual(90); if(i) expect(r.t-S8_WARM[i-1]!.t).toBeGreaterThanOrEqual(7); }
});
