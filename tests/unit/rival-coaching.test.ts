import {describe,it,expect} from 'vitest';
import {coachTexts,coachMessage,coachGrade} from '../../src/services/training/coaching';
import {rivals} from '../../src/services/training/rivals';
describe('rival coaching',()=>{it('provides personal messages and variation for every rival',()=>{for(const r of rivals){expect(Object.keys(coachTexts[r.id])).toHaveLength(16);expect(coachMessage(r.id,'lowPower',0)).not.toBe(coachMessage(r.id,'lowPower',1));}expect(new Set(rivals.map(r=>coachMessage(r.id,'work'))).size).toBe(7);});it('grades available measurements only',()=>{expect(coachGrade(null,null)).toBe('endUnknown');expect(coachGrade(90,null)).toBe('endGood');expect(coachGrade(90,30)).toBe('endMid');expect(coachGrade(20,30)).toBe('endLow');});});
