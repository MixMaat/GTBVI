import { describe, expect, it } from 'vitest';
import { validScenery, sceneryOptions, wrapOffset, sceneryPreference, setSceneryPreference } from '../../src/ui/scenery-627';
describe('modulaire scenery', () => {
  it('behoudt Vice City als fallback', () => { expect(validScenery(null)).toBe('vice-city'); expect(validScenery('unknown')).toBe('vice-city'); });
  it('kiest omgevingen onafhankelijk per spel', () => { try { setSceneryPreference('vluchten','ocean-drive'); setSceneryPreference('route','suburbia'); expect(sceneryPreference('vluchten')).toBe('ocean-drive'); expect(sceneryPreference('route')).toBe('suburbia'); expect(sceneryPreference('speed')).toBe('vice-city'); } finally { setSceneryPreference('vluchten','vice-city'); setSceneryPreference('route','vice-city'); } });
  it('biedt Eindhoven uitsluitend aan bij de vier buitenspellen', () => {
    for (const game of ['vluchten','route','ftp-test','sprint8'] as const) {
      expect(sceneryOptions(game).some(([id])=>id==='eindhoven')).toBe(true);
      setSceneryPreference(game,'eindhoven'); expect(sceneryPreference(game)).toBe('eindhoven'); setSceneryPreference(game,'vice-city');
    }
    for (const game of ['training','speed','achtervolging'] as const) {
      expect(sceneryOptions(game).some(([id])=>id==='eindhoven')).toBe(false);
      setSceneryPreference(game,'eindhoven'); expect(sceneryPreference(game)).toBe('vice-city');
    }
  });
  it('herhaalt stroken ook bij negatieve afstand', () => { expect(wrapOffset(105,100)).toBe(5); expect(wrapOffset(-5,100)).toBe(95); expect(wrapOffset(NaN,100)).toBe(0); });
});
