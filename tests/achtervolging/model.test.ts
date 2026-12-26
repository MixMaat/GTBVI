import {describe,it,expect} from 'vitest';
import {advance,initial,zone} from '../../src/games/achtervolging/model';
describe('Achtervolging',()=>{it('scores and wins',()=>{expect(advance(initial(),5,25,25,'Normal',5)).toMatchObject({score:75,outcome:'won'});});it('loses after warning',()=>{expect(advance({...initial(),gap:50},10,25,25,'Normal',Infinity).outcome).toBe('lost');});it('clears warning',()=>{expect(advance({...initial(),warning:4},1,25,25,'Hard',Infinity).warning).toBe(0);});it('narrows survival zone',()=>{expect(zone('Normal',120,true)).toEqual({min:12,max:28});});});
