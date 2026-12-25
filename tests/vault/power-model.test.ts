import {describe,it,expect} from 'vitest';
import {VaultPowerModel} from '../../src/games/vault/power-model';
const start=()=>{const m=new VaultPowerModel(200);m.advance(33);return m;};
describe('vault power',()=>{
 it('opens and earns at target',()=>{const m=start();for(let i=0;i<20;i++)m.tick(1,150);expect(m.opening).toBe(100);expect(m.money).toBeGreaterThan(0);});
 it('alarms once per continuous high effort',()=>{const m=start();m.tick(1,200);m.tick(1,200);expect(m.alarms).toBe(1);expect(m.remaining).toBe(68);m.tick(1,200);expect(m.alarms).toBe(1);});
 it('closes after five seconds very low, without alarm',()=>{const m=start();for(let i=0;i<5;i++)m.tick(1,0);expect(m.phase).toBe('closing');expect(m.alarms).toBe(0);});
 it('does not count missing data as zero',()=>{const m=start();m.tick(10,null);expect(m.remaining).toBe(75);expect(m.phase).toBe('vault');});
});
