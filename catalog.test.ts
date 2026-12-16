// Routecatalogus: zoeken, filteren, sorteren, en de regel voor ontbrekende waarden.
import { describe, it, expect } from 'vitest';
import { zoek, filter, sorteer } from '../../src/services/routes/catalog';
import type { RouteDef } from '../../src/services/routes/types';

const r = (id: string, name: string, km: number, asc: number | null, bron: 'standaard' | 'gpx' = 'standaard'): RouteDef => ({
  id, name, bron, fileName: null, distanceM: km * 1000, ascentM: asc, descentM: asc,
  ascentBron: asc === null ? null : 'routeprofiel', maxGradePct: null, profile: null, geo: null, hoogteNotitie: null,
});
const LIJST = [
  r('a', 'Vice Mountain', 3.5, 120),
  r('b', 'Ocean Crest', 9.6, 380),
  r('c', 'Eigen rit Noord', 12.0, null, 'gpx'),
  r('d', 'Coral Hills', 4.1, 55),
  r('e', 'Zandweg', 2.0, null, 'gpx'),
];

describe('zoeken', () => {
  it('zoekt op naam, hoofdletterongevoelig', () => {
    expect(zoek(LIJST, 'OCEAN').map((x) => x.id)).toEqual(['b']);
  });
  it('lege zoekterm geeft alles terug', () => {
    expect(zoek(LIJST, '   ').length).toBe(LIJST.length);
  });
});

describe('filteren', () => {
  it('afstand (km) filtert op bereik', () => {
    expect(filter(LIJST, { minKm: 4, maxKm: 10 }).map((x) => x.id).sort()).toEqual(['b', 'd']);
  });
  it('routetype: alleen eigen GPX-routes', () => {
    expect(filter(LIJST, { type: 'gpx' }).map((x) => x.id).sort()).toEqual(['c', 'e']);
  });
  it('hoogtefilter sluit routes zonder hoogte-informatie uit (onbekend is niet 0)', () => {
    expect(filter(LIJST, { minStijging: 0 }).map((x) => x.id).sort()).toEqual(['a', 'b', 'd']);
  });
  it('zonder hoogtefilter blijven routes zonder hoogte gewoon in de lijst', () => {
    expect(filter(LIJST, { maxKm: 100 }).length).toBe(LIJST.length);
  });
});

describe('sorteren', () => {
  it('afstand oplopend en aflopend', () => {
    expect(sorteer(LIJST, 'afstand', 'oplopend')[0]!.id).toBe('e');
    expect(sorteer(LIJST, 'afstand', 'aflopend')[0]!.id).toBe('c');
  });
  it('hoogte: onbekend staat altijd achteraan, in beide richtingen', () => {
    const op = sorteer(LIJST, 'hoogte', 'oplopend').map((x) => x.id);
    const af = sorteer(LIJST, 'hoogte', 'aflopend').map((x) => x.id);
    expect(op.slice(-2).sort()).toEqual(['c', 'e']);
    expect(af.slice(-2).sort()).toEqual(['c', 'e']);
    expect(op[0]).toBe('d');
    expect(af[0]).toBe('b');
  });
  it('naam alfabetisch', () => {
    expect(sorteer(LIJST, 'naam').map((x) => x.name)[0]).toBe('Coral Hills');
  });
  it('laatst gereden: routes zonder ritgeschiedenis achteraan', () => {
    const laatst = new Map([['d', 200], ['a', 100]]);
    const s = sorteer(LIJST, 'laatst', 'aflopend', laatst).map((x) => x.id);
    expect(s.slice(0, 2)).toEqual(['d', 'a']);
    expect(s.slice(2).sort()).toEqual(['b', 'c', 'e']);
  });
});
