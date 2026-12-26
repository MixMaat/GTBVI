import {describe,it,expect} from 'vitest';
import {VaultPowerModel} from '../../src/games/vault/power-model';
const start=()=>{const m=new VaultPowerModel(200);m.advance(40);return m;};
describe('vault power',()=>{
 it('opens and earns at target',()=>{const m=start();for(let i=0;i<20;i++)m.tick(1,150);expect(m.opening).toBe(100);expect(m.money).toBeGreaterThan(0);});
 it('escalates continuous high effort with five seconds between alarms',()=>{const m=start();m.tick(1,200);m.tick(1,200);expect(m.alarms).toBe(1);expect(m.remaining).toBe(68);m.tick(1,200);expect(m.alarms).toBe(1);for(let i=0;i<4;i++)m.tick(1,200);expect(m.alarms).toBe(2);expect(m.remaining).toBe(53);for(let i=0;i<5;i++)m.tick(1,200);expect(m.alarms).toBe(3);expect(m.phase).toBe('closing');});
 it('closes after five seconds very low, without alarm',()=>{const m=start();for(let i=0;i<5;i++)m.tick(1,0);expect(m.phase).toBe('closing');expect(m.alarms).toBe(0);});
 it('preserves loot when the third alarm closes the vault',()=>{const m=start();for(let i=0;i<20;i++)m.tick(1,150);const loot=m.money;for(let i=0;i<15&&m.phase==='vault';i++)m.tick(1,200);expect(m.alarms).toBe(3);expect(m.money).toBe(loot);});
 it('does not count missing data as zero',()=>{const m=start();m.tick(10,null);expect(m.remaining).toBe(75);expect(m.phase).toBe('vault');});
});
