import { describe, expect, it, vi } from 'vitest';
import type { RenderContext } from '../../src/types/game';
import { achtervolgingsIntensiteit, nieuweStatus } from '../../src/games/vluchten/model';
import { tekenVluchten, winkelIntroOffset } from '../../src/games/vluchten/render';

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

    status.elapsed = 4;
    status.stars = 2;
    status.gapM = 30;
    tekenVluchten(rc, status);

    expect(icons).toContainEqual(['🚴', 216, 320, 76]);
    expect(icons.some(([value, x, y]) => value === '🚓' && x > 216 && y === 320)).toBe(true);
    expect(texts.map(([value]) => value).join(' ')).not.toContain('supermarkt overvallen');
  });

  it('tekent de winkelintro als losse lagen en spiegelt alleen de winkelier', () => {
    const sprites: Array<{ id: string; x: number; bottom: number; height: number; left?: boolean }> = [];
    const rc: RenderContext = {
      text: vi.fn(), circle: vi.fn(), rect: vi.fn(),
      sprite: (id, x, bottom, height, left) => { sprites.push({ id, x, bottom, height, left }); return true; },
    };
    const status = nieuweStatus();
    tekenVluchten(rc, status);
    expect(sprites.map(s => s.id)).toEqual([
      'escapeShop', 'escapeLoot', 'escapeWoman', 'escapeShopkeeper', 'escapeWitness', 'escapeCaller',
    ]);
    expect(sprites.find(s => s.id === 'escapeShopkeeper')?.left).toBe(true);
    expect(sprites.some(s => s.id === 'fugitive')).toBe(false);
  });

  it('schuift de winkelintro vanaf 3 seconden naar links en toont daarna de vluchter', () => {
    expect(winkelIntroOffset(0)).toBe(0);
    expect(winkelIntroOffset(3)).toBe(0);
    expect(winkelIntroOffset(5)).toBeLessThan(0);
    expect(winkelIntroOffset(8)).toBe(-800);
    const sprites: string[] = [];
    const rc: RenderContext = {
      text: vi.fn(), circle: vi.fn(), rect: vi.fn(),
      sprite: (id) => { sprites.push(id); return true; },
    };
    const status = nieuweStatus(); status.elapsed = 8;
    tekenVluchten(rc, status);
    expect(sprites).not.toContain('escapeShop');
    expect(sprites).toContain('fugitive');
  });

});
