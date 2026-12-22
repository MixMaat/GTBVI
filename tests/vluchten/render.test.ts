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
    expect(icons.some(([value]) => value === '🚲')).toBe(true);
    expect(texts.map(([value]) => value).join(' ')).not.toContain('supermarkt overvallen');
  });
});


describe('Vluchten politieopstelling en winkelintro', () => {
  it('tekent winkel, omstanders en gespiegeld winkelier in openingsfase', () => {
    const sprites: Array<[string, number, number, number, boolean | undefined]> = [];
    const rc: RenderContext = { text: vi.fn(), circle: vi.fn(), rect: vi.fn(), emoji: vi.fn(), gradientRect: vi.fn(), polygon: vi.fn(), line: vi.fn(), sprite: (id, x, bottom, height, left) => { sprites.push([id, x, bottom, height, left]); return true; } };
    const s = nieuweStatus(); s.elapsed = 1; tekenVluchten(rc, s);
    expect(sprites.some(([id]) => id === 'shopBuilding')).toBe(true);
    expect(sprites.some(([id, , , , left]) => id === 'shopkeeper' && left === true)).toBe(true);
    expect(sprites.some(([id]) => id === 'shopCaller')).toBe(true);
  });
  it('tekent bij zes sterren twee politiefietsers, drie autos en helikopter', () => {
    const sprites: string[] = [];
    const rc: RenderContext = { text: vi.fn(), circle: vi.fn(), rect: vi.fn(), emoji: vi.fn(), gradientRect: vi.fn(), polygon: vi.fn(), line: vi.fn(), sprite: (id) => { sprites.push(id); return true; } };
    const s = nieuweStatus(); s.elapsed = 20; s.fase = 'achtervolging'; s.stars = 6; s.gapM = 80; tekenVluchten(rc, s);
    expect(sprites.filter(id => id === 'police')).toHaveLength(2);
    expect(sprites.filter(id => id === 'car')).toHaveLength(3);
    expect(sprites).toContain('helicopter');
  });
});
