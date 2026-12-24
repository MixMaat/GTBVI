import { describe, expect, it } from 'vitest';
import { scenerySpeed, riderGap, pedalFrame } from '../../src/ui/multiplayer-sprint-motion';
describe('multiplayer presentation', () => {
  it('scrolls in the singleplayer direction and responds to cadence and phase', () => {
    expect(scenerySpeed(90,false)).toBeGreaterThan(0);
    expect(scenerySpeed(90,true)).toBeGreaterThan(scenerySpeed(90,false));
    expect(scenerySpeed(100,false)).toBeGreaterThan(scenerySpeed(50,false));
  });
  it('places the leading rival left and regroups outside sprints', () => {
    expect(riderGap(20,40,true)).toBe(-80);
    expect(riderGap(40,20,true)).toBe(80);
    expect(riderGap(40,20,false)).toBe(0);
    expect(riderGap(1000,0,true)).toBe(440);
  });
  it('animates each rider at their own cadence', () => {
    expect(pedalFrame(2,0,1)).toBe(2);
    expect(pedalFrame(0,60,.5)).toBe(4);
  });
});
