import { describe, expect, it } from 'vitest';
import { validScenery, sceneryOptions, wrapOffset, sceneryPreference, setSceneryPreference, sceneryTravelOffset, type SceneryGame } from '../../src/ui/scenery-627';
describe('modulaire scenery', () => {
  it('behoudt Vice City als fallback', () => { expect(validScenery(null)).toBe('vice-city'); expect(validScenery('unknown')).toBe('vice-city'); });
  it('kiest omgevingen onafhankelijk per spel', () => { try { setSceneryPreference('vluchten','ocean-drive'); setSceneryPreference('route','suburbia'); expect(sceneryPreference('vluchten')).toBe('ocean-drive'); expect(sceneryPreference('route')).toBe('suburbia'); expect(sceneryPreference('speed')).toBe('vice-city'); } finally { setSceneryPreference('vluchten','vice-city'); setSceneryPreference('route','vice-city'); } });
  it('behoudt de opgeslagen Eindhoven-keuze voor Sprint 8 en wisselt onafhankelijk tussen beide locaties', () => {
    localStorage.setItem('gtb-scenery-627-sprint8','eindhoven');
    try {
      expect(sceneryPreference('sprint8')).toBe('eindhoven');
      expect(localStorage.getItem('gtb-scenery-627-sprint8')).toBe('eindhoven');
      setSceneryPreference('sprint8','philips-stadion');
      expect(sceneryPreference('sprint8')).toBe('philips-stadion');
      expect(localStorage.getItem('gtb-scenery-627-sprint8')).toBe('philips-stadion');
      expect(sceneryPreference('route')).toBe('vice-city');
      expect(sceneryPreference('ftp-test')).toBe('vice-city');
    } finally { setSceneryPreference('sprint8','vice-city'); }
  });
  it('biedt precies de juiste omgevingen in ieder buitenspel aan', () => {
    const base = ['vice-city','ocean-drive','suburbia'];
    const europe=['italy','france'];
    const expected: Record<SceneryGame, string[]> = {
      sprint8: [...base,'eindhoven','philips-stadion','holland','alkmaar','az-stadion',...europe,'colosseum','roubaix','rotterdam','de-kuip'], route: [...base,'eindhoven','philips-stadion','holland','alkmaar','az-stadion',...europe,'colosseum','roubaix','rotterdam','de-kuip'], 'ftp-test': [...base,'eindhoven','philips-stadion','holland','alkmaar','az-stadion',...europe,'colosseum','roubaix','rotterdam','de-kuip'],
      vluchten: [...base,'eindhoven','holland','alkmaar',...europe,'rotterdam'], training: base, speed: [...base,'eindhoven','philips-stadion','holland','alkmaar','az-stadion',...europe,'colosseum','roubaix','rotterdam','de-kuip'], achtervolging: [...base,'eindhoven','philips-stadion','holland','alkmaar','az-stadion',...europe,'colosseum','roubaix','rotterdam','de-kuip'],
    };
    for (const game of Object.keys(expected) as SceneryGame[]) {
      expect(sceneryOptions(game).map(([id])=>id)).toEqual(expected[game]);
      try {
        for (const id of ['eindhoven','philips-stadion','holland','alkmaar','az-stadion',...europe,'colosseum','roubaix','rotterdam','de-kuip']) {
          setSceneryPreference(game,id);
          expect(sceneryPreference(game)).toBe(expected[game].includes(id)?id:'vice-city');
        }
      } finally { setSceneryPreference(game,'vice-city'); }
    }
  });
  it('gebruikt de juiste tekenrichting per spel, onafhankelijk van de gekozen omgeving', () => {
    expect(sceneryTravelOffset('sprint8',20)).toBe(-20);
    expect(sceneryTravelOffset('ftp-test',20)).toBe(20);
    expect(sceneryTravelOffset('route',20)).toBe(20);
    expect(sceneryTravelOffset('vluchten',20)).toBe(20);
    expect(sceneryTravelOffset('speed',20)).toBe(20);
    expect(sceneryTravelOffset('achtervolging',20)).toBe(20);
  });
  it('herhaalt stroken ook bij negatieve afstand', () => { expect(wrapOffset(105,100)).toBe(5); expect(wrapOffset(-5,100)).toBe(95); expect(wrapOffset(NaN,100)).toBe(0); });
});
