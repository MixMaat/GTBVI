import {it,expect} from 'vitest';
import {VaultVersusModel} from '../../src/games/vault/versus-model';
it('starts both rounds with full scoring time after shared countdown',()=>{const m=new VaultVersusModel([200,200]);m.tick(30,[150,150]);expect(m.phase).toBe('countdown');m.tick(7,[150,150]);expect(m.remaining).toBe(90);expect(m.scores).toEqual([0,0]);m.tick(90,[150,150]);m.tick(30,[150,150]);expect(m.round).toBe(2);expect(m.remaining).toBe(90);m.tick(120,[150,150]);expect(m.phase).toBe('finished');expect(m.scores).toEqual([9000,9000]);});
