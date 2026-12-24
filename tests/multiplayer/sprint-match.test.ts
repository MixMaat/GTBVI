import { describe, expect, it } from 'vitest';
import { phaseAt, MATCH_SECONDS } from '../../src/services/multiplayer/sprint-match';
describe('separate multiplayer sprint schedule', () => {
 it('has eight thirty-second sprints with ninety-second recoveries', () => {
  for(let i=0;i<8;i++) { const t=150+i*120; expect(phaseAt(t)).toMatchObject({label:'Sprint',round:i+1,remaining:30}); expect(phaseAt(t+29)).toMatchObject({label:'Sprint',remaining:1}); expect(phaseAt(t+30).label).toBe(i===7?'Cooling-down':'Herstel'); }
  expect(phaseAt(139).label).toBe('Warming-up'); expect(phaseAt(MATCH_SECONDS).label).toBe('Afgelopen');
 });
});
