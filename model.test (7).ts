import { describe, expect, it } from 'vitest';
import { activeerHulpmiddel, energiePerSeconde, nieuweStatus, stap, trainerInstelling } from '../../src/games/vluchten/model';
import type { Instellingen } from '../../src/games/vluchten/model';

const settings: Instellingen = { ftp: 200, kg: 75, mode: 'sim', moeilijkheid: 'normaal' };

describe('Vluchten-spelmodel', () => {
  it('start met 30 seconden voorsprong en start daarna de achtervolging', () => {
    const s = nieuweStatus();
    expect(s.fase).toBe('op-de-vlucht');
    stap(s, 0.5, { power: 150, cadence: 90, speedKmh: 30 }, settings);
    expect(s.fase).toBe('op-de-vlucht');
    for (let i = 0; i < 59; i++) stap(s, 0.5, { power: 150, cadence: 90, speedKmh: 30 }, settings);
    expect(s.fase).toBe('achtervolging');
    expect(s.stars).toBe(1);
  });
  it('bouwt energie op afhankelijk van vermogen ten opzichte van FTP', () => {
    expect(energiePerSeconde(80, 200)).toBe(0);
    expect(energiePerSeconde(120, 200)).toBeGreaterThan(0);
    expect(energiePerSeconde(200, 200)).toBeGreaterThan(energiePerSeconde(120, 200));
  });
  it('laat een hulpmiddel alleen toe bij voldoende energie en zonder ander actief effect', () => {
    const s = nieuweStatus(); s.fase = 'achtervolging';
    expect(activeerHulpmiddel(s, 'windvoordeel')).toBe(true);
    expect(s.energy).toBe(70);
    expect(activeerHulpmiddel(s, 'rookbom')).toBe(false);
  });
  it('past windvoordeel en wegversperring toe op de trainerinstelling', () => {
    const s = nieuweStatus(); s.fase = 'achtervolging';
    s.activeEffects = [{ id: 'windvoordeel', resterend: 5 }];
    expect(trainerInstelling(s, settings)).toEqual({ mode: 'sim', value: -2 });
    s.activeEffects = [{ id: 'wegversperring', resterend: 5 }];
    expect(trainerInstelling(s, settings)).toEqual({ mode: 'sim', value: 2 });
  });
  it('laat een wegversperring slagen als de speler minimaal drie seconden het doel haalt', () => {
    const s = nieuweStatus(); s.fase = 'achtervolging';
    s.activeEffects = [{ id: 'wegversperring', resterend: 5 }]; s.roadblockRemaining = 5;
    for (let i = 0; i < 10; i++) stap(s, 0.5, { power: 200, cadence: 90, speedKmh: 30 }, settings);
    expect(s.roadblockSuccess).toBe(true);
  });
  it('kan in ERG-modus het doelvermogen tijdelijk aanpassen', () => {
    const s = nieuweStatus(); s.activeEffects = [{ id: 'wegversperring', resterend: 5 }];
    expect(trainerInstelling(s, { ...settings, mode: 'erg' })).toEqual({ mode: 'erg', value: 149.5 });
  });
  it('eindigt wanneer de politie de speler inhaalt', () => {
    const s = nieuweStatus(); s.fase = 'achtervolging'; s.gapM = 0.01; s.stars = 6;
    const out = stap(s, 0.5, { power: 100, cadence: 80, speedKmh: 20 }, settings);
    expect(out.done).toBe(true); expect(s.fase).toBe('gepakt');
  });
});
