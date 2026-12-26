import {describe,it,expect} from 'vitest';
import {VaultCombinationModel} from '../../src/games/vault/combination-model';
describe('vault combination',()=>{
 it('opens with correct power and cadence',()=>{const m=new VaultCombinationModel(200,()=>0);m.advance(40);for(let i=0;i<35;i++)m.tick(1,150,m.target??65);expect(m.step).toBe(3);expect(m.opening).toBe(100);expect(m.money).toBeGreaterThan(0);});
 it('alarms on high power and pauses without cadence',()=>{const m=new VaultCombinationModel(200,()=>0);m.advance(40);m.tick(2,200,65);expect(m.alarms).toBe(1);const t=m.remaining;m.tick(2,150,null);expect(m.remaining).toBe(t);});
});
