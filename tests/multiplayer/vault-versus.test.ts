import { describe,it,expect } from 'vitest';
import { VaultVersusModel } from '../../src/games/vault/versus-model';
describe('vault versus',()=>{
 it('normalizes FTP and swaps roles after recovery',()=>{const m=new VaultVersusModel([200,300]);m.tick(30,[200,300]);expect(m.phase).toBe('countdown');m.tick(7,[200,300]);expect(m.scores).toEqual([0,0]);m.tick(90,[200,300]);expect(m.opening).toBe(50);expect(m.scores).toEqual([4500,4500]);m.tick(30,[200,300]);expect(m.cracker).toBe(1);m.tick(90,[200,300]);m.tick(30,[200,300]);expect(m.phase).toBe('finished');expect(m.scores).toEqual([9000,9000]);});
 it('moves both ways and conserves money',()=>{const m=new VaultVersusModel([200,300]);m.tick(30,[200,300]);m.tick(7,[200,300]);m.tick(20,[300,150]);expect(m.opening).toBe(100);m.tick(20,[100,450]);expect(m.opening).toBe(0);expect(m.scores[0]+m.scores[1]).toBeCloseTo(4000);});
});
