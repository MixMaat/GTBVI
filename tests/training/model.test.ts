import {describe,it,expect} from 'vitest';
import {validateTraining,segmentAt} from '../../src/services/training/model';
describe('training',()=>{it('switches at boundary',()=>{const t=validateTraining({name:'Test',segments:[{mode:'erg',seconds:10,target:80},{mode:'sim',seconds:20,target:2}]});expect(segmentAt(t,10)).toBe(1);expect(segmentAt(t,30)).toBe(-1);});it('rejects invalid target',()=>expect(()=>validateTraining({name:'Test',segments:[{mode:'erg',seconds:10,target:999}]})).toThrow());});
