import { describe, expect, it, vi } from 'vitest';
import type { RenderContext } from '../../src/types/game';
import { nieuweStatus } from '../../src/games/vluchten/model';
import { tekenVluchten } from '../../src/games/vluchten/render';

describe('Vluchten-weergave', () => {
  it('tekent de vluchter in de zichtbare voorgrond en toont het verhaalbericht', () => {
    const circles: Array<[number, number, number, string]> = [];
    const texts: Array<[string, number, number]> = [];
    const rc: RenderContext = {
      text: (value, x, y) => texts.push([value, x, y]),
      circle: (x, y, r, color) => circles.push([x, y, r, color]),
      rect: vi.fn(),
      gradientRect: vi.fn(),
      polygon: vi.fn(),
      line: vi.fn(),
    };
    const status = nieuweStatus();
    status.message = 'Je hebt net in Vice City een supermarkt overvallen.';
    status.messageRemaining = 5;

    tekenVluchten(rc, status);

    // Hoofd van de voorgrondfietser (x=220, y=382, schaal=1.65).
    expect(circles.some(([x, y]) => Math.abs(x - 221.65) < 0.01 && Math.abs(y - 304.45) < 0.01)).toBe(true);
    expect(texts.some(([value]) => value.includes('supermarkt overvallen'))).toBe(true);
  });
});
