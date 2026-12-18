import { describe, expect, it, vi } from 'vitest';
import type { RenderContext } from '../../src/types/game';
import { nieuweStatus } from '../../src/games/vluchten/model';
import { tekenVluchten } from '../../src/games/vluchten/render';

describe('Vluchten-weergave', () => {
  it('tekent de vluchter in de zichtbare voorgrond en toont het verhaalbericht', () => {
    const icons: Array<[string, number, number, number]> = [];
    const circles: Array<[number, number, number, string]> = [];
    const texts: Array<[string, number, number]> = [];
    const rc: RenderContext = {
      text: (value, x, y) => texts.push([value, x, y]),
      circle: (x, y, r, color) => circles.push([x, y, r, color]),
      rect: vi.fn(),
      emoji: (value, x, y, size) => icons.push([value, x, y, size]),
      gradientRect: vi.fn(),
      polygon: vi.fn(),
      line: vi.fn(),
    };
    const status = nieuweStatus();
    status.message = 'Je hebt net in Vice City een supermarkt overvallen.';
    status.messageRemaining = 5;

    status.stars = 2;
    status.gapM = 30;
    tekenVluchten(rc, status);

    expect(icons).toContainEqual(['🚴', 216, 320, 76]);
    expect(icons.some(([value, x, y]) => value === '🚓' && x > 216 && y === 320)).toBe(true);
    expect(texts.some(([value]) => value.includes('supermarkt overvallen'))).toBe(true);
  });
});
