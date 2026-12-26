import {it,expect} from 'vitest';
import {VaultCadenceModel} from '../../src/games/vault/cadence-model';
import {VaultCombinationModel} from '../../src/games/vault/combination-model';
it('does not expose the previous cadence target on a new round',()=>{
 for(const m of [new VaultCadenceModel(200,()=>0),new VaultCombinationModel(200,()=>0)]){
  m.advance(40);m.tick(1,150,65);expect(m.target).not.toBeNull();
  m.advance(m.remaining+34);expect(m.round).toBe(2);expect(m.target).toBeNull();
  m.tick(1,150,65);expect(m.target).not.toBeNull();
 }
});
