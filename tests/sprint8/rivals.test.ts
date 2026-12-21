import { describe, it, expect } from 'vitest';
import { rivalFactor, sprintOpponent } from '../../src/games/sprint8/rivals';
describe('Sprint 8 rivals', () => {
  it('seven distinct rivals, Dante in the finale, increasing average strength', () => {
    const rounds = Array.from({length:8}, (_,i)=>i+1);
    expect(new Set(rounds.map(sprintOpponent)).size).toBe(7);
    expect(sprintOpponent(8)).toBe('dante');
    const means = rounds.map(r=>Array.from({length:120},(_,i)=>rivalFactor(r,(i+.5)/120)).reduce((a,b)=>a+b,0)/120);
    expect(means[0]).toBeCloseTo(.85); expect(means[7]).toBeCloseTo(1.25);
    means.slice(1).forEach((m,i)=>expect(m).toBeGreaterThan(means[i]!));
  });
  it('Axel starts fast and Kai finishes fast', () => {
    expect(rivalFactor(3,.1)).toBeGreaterThan(rivalFactor(3,.9));
    expect(rivalFactor(5,.1)).toBeLessThan(rivalFactor(5,.9));
  });
});
