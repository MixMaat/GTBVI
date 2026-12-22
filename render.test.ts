import { describe, expect, it, vi } from 'vitest';
import type { RenderContext } from '../../src/types/game';
import { achtervolgingsIntensiteit, nieuweStatus } from '../../src/games/vluchten/model';
import { tekenVluchten } from '../../src/games/vluchten/render';

describe('Vluchten-weergave', () => {
  it('bouwt de sirenedruk op met afstand en sterren, uitsluitend tijdens de achtervolging', () => {
    const s = nieuweStatus();
    expect(achtervolgingsIntensiteit(s)).toBe(0);
    s.fase = 'achtervolging'; s.stars = 1;
    const basis = achtervolgingsIntensiteit(s);
    s.policeNear = .8; const dichtbij = achtervolgingsIntensiteit(s);
    expect(dichtbij).toBeGreaterThan(basis);
    s.stars = 6; expect(achtervolgingsIntensiteit(s)).toBeGreaterThan(dichtbij);
    s.fase = 'gepakt'; expect(achtervolgingsIntensiteit(s)).toBe(0);
  });
  it('tekent de vluchter in de zichtbare voorgrond zonder verhaaltekst over het decor', () => {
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
    expect(texts.map(([value]) => value).join(' ')).not.toContain('supermarkt overvallen');
  });
});

describe('Vluchten-audiovisuele feedback', () => {
  it('verhoogt sirenedruk merkbaar wanneer de politie dichterbij komt en meer sterren heeft', () => {
    const s = nieuweStatus();
    s.fase = 'achtervolging';
    const basis = achtervolgingsIntensiteit(s);
    s.policeNear = 0.8;
    const dichtbij = achtervolgingsIntensiteit(s);
    s.stars = 6;
    const veelEenheden = achtervolgingsIntensiteit(s);
    expect(dichtbij).toBeGreaterThan(basis);
    expect(veelEenheden).toBeGreaterThan(dichtbij);
  });
});
