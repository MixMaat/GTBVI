import {describe,it,expect} from 'vitest';
import {VaultCadenceModel} from '../../src/games/vault/cadence-model';
describe('vault cadence',()=>{
 it('holds a code step and preserves it when cadence drops',()=>{const m=new VaultCadenceModel(200,()=>0);m.advance(40);for(let i=0;i<6;i++)m.tick(1,110,65);expect(m.step).toBe(1);for(let i=0;i<8;i++)m.tick(1,110,0);expect(m.step).toBe(1);expect(m.alarms).toBe(0);expect(m.opening).toBeCloseTo(100/3);});
 it('pauses on missing cadence',()=>{const m=new VaultCadenceModel(200);m.advance(40);m.tick(5,110,null);expect(m.remaining).toBe(75);expect(m.targetPower()).toBe(110);});
});
