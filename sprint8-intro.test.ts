import { describe, it, expect } from 'vitest';
import { warmIntro, rivalDepth } from '../../src/ui/sprint8-intro';
import { sprintOpponent } from '../../src/games/sprint8/rivals';
describe('Sprint 8 introductie', () => {
  it('introduceert alle acht rondes in de bestaande warming-up', () => {
    for (let i = 0; i < 8; i++) {
      const intro = warmIntro(4 + i * 17 + 6, 1280, 400);
      expect(intro?.round).toBe(i + 1);
      expect(intro?.id).toBe(sprintOpponent(i + 1));
    }
    expect(warmIntro(0, 1280, 400)).toBeUndefined();
    expect(warmIntro(140, 1280, 400)).toBeUndefined();
  });
  it('rijdt van rechts naar de speler en vervolgens links uit beeld', () => {
    expect(warmIntro(4, 1280, 400)!.x).toBeGreaterThan(1280);
    expect(warmIntro(8, 1280, 400)!.x).toBe(warmIntro(16, 1280, 400)!.x);
    expect(warmIntro(20.99, 1280, 400)!.x).toBeLessThan(0);
  });
  it('varieert de diepte zonder de wedstrijdpositie te wijzigen', () => {
    expect(rivalDepth(1)).not.toEqual(rivalDepth(2));
    expect(rivalDepth(3).scale).toBeLessThan(1);
  });
});
