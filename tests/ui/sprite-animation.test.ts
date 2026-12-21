import { describe, expect, it } from 'vitest';
import { pedalPhase } from '../../src/ui/sprites';
import { sprintOpponent } from '../../src/ui/sprint8-view';

describe('Patch 6.9 animaties', () => {
  it('volgt de cadans en houdt de stand bij stilstand vast', () => {
    expect(pedalPhase(0,60,125)).toBeCloseTo(1/8);
    expect(pedalPhase(.75,60,250)).toBe(0);
    expect(pedalPhase(.5,0,250)).toBe(.5);
    expect(pedalPhase(.5,NaN,250)).toBe(.5);
  });
  it('toont zeven unieke rivalen en Dante in de finale', () => {
    expect(new Set(Array.from({length:7},(_,i)=>sprintOpponent(i+1))).size).toBe(7);
    expect(sprintOpponent(8)).toBe('dante');
  });
});
