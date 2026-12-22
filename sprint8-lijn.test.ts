import { describe, it, expect } from 'vitest';
import { sprintLijnX, sprintAftelling } from '../../src/ui/sprint8-view';
describe('Sprint 8 lijn en aftelling', () => {
  it('begint buiten beeld en passeert de fietser op nul', () => {
    for (const x of [320, 640, 960]) {
      expect(sprintLijnX(x, 5)).toBe(-40);
      expect(sprintLijnX(x, 0)).toBe(x);
      expect(sprintLijnX(x, -0.5)).toBeGreaterThan(x);
    }
  });
  it('volgt de resterende tijd lineair, onafhankelijk van snelheid', () => {
    expect(sprintLijnX(640, 2.5)).toBe(300);
    expect(sprintLijnX(640, 0)).toBe(640);
    expect(sprintLijnX(640, -5)).toBe(1320);
  });
  it('toont geen nul', () => {
    expect([3, 2, 1, 0].map(sprintAftelling)).toEqual(['3', '2', '1', 'START!']);
  });
});
