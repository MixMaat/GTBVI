import { describe, it, expect } from 'vitest';
import { rivalFactor, rivalIntervalFactor, sprintOpponent } from '../../src/games/sprint8/rivals';
describe('Sprint 8 rivals', () => {
  it('seven distinct rivals, Dante in the finale, increasing average strength', () => {
    const rounds = Array.from({length:8}, (_,i)=>i+1);
    expect(new Set(rounds.map(sprintOpponent)).size).toBe(7);
    expect(sprintOpponent(8)).toBe('dante');
    const means = rounds.map(r=>Array.from({length:120},(_,i)=>rivalFactor(r,(i+.5)/120)).reduce((a,b)=>a+b,0)/120);
    expect(means[0]).toBeCloseTo(.85); expect(means[7]).toBeCloseTo(1.25);
    means.slice(1).forEach((m,i)=>expect(m).toBeGreaterThan(means[i]!));
  });
  it('matches the approved individual profiles', () => {
    for (const r of [1,6]) expect(rivalFactor(r,.05)).toBeGreaterThan(rivalFactor(r,.95));
    for (const r of [4,7]) expect(rivalFactor(r,.05)).toBeLessThan(rivalFactor(r,.95));
    for (const r of [3,5]) expect(rivalFactor(r,.05)).toBeCloseTo(rivalFactor(r,.95));
    for (const r of [2,8]) {
      const f = Array.from({length:6}, (_,i)=>rivalFactor(r,(i+.5)/6));
      expect(f[1]).not.toBe(f[0]); expect(f[2]).not.toBe(f[1]);
      expect((f[1]! - f[0]!) * (f[2]! - f[1]!)).toBeLessThan(0);
    }
  });
  it('preserves round strength even with uneven simulation steps', () => {
    const strengths = [.85,.90,.95,1,1.05,1.10,1.15,1.25];
    for (let r=1;r<=8;r++) {
      const edges = [0,.07,.29,.51,.88,1];
      const mean = edges.slice(1).reduce((sum,b,i)=>sum + (b-edges[i]!) * rivalIntervalFactor(r,edges[i]!,b),0);
      expect(mean).toBeCloseTo(strengths[r-1]!,10);
    }
  });
});
