import {describe,it,expect} from 'vitest';
import {rivals,durations,rivalTraining} from '../../src/services/training/rivals';
describe('rival training',()=>{it('generates all 124 valid exact-duration variants',()=>{let count=0;for(const r of rivals)for(const m of durations(r.id))for(let l=0;l<4;l++){const t=rivalTraining(r.id,m,l);expect(t.segments.reduce((a,s)=>a+s.seconds,0)).toBe(m*60);expect(t.segments.length).toBeLessThanOrEqual(100);count++;}expect(count).toBe(124);});});
