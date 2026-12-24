import { describe, it, expect } from 'vitest';
import { riderId, riderIds } from '../../src/ui/rider-choice';
import { apply, newRoom } from '../../src/services/multiplayer/lobby';
describe('rider choice', () => {
  it('allows nine civilian riders and rejects police', () => {
    expect(riderIds.length).toBe(9); expect(riderId('police')).toBe('player');
    for (const id of riderIds) expect(riderId(id)).toBe(id);
  });
  it('stores the choice on the existing join command', () => {
    const r=apply(newRoom('ABC123','a','sprint8'),'a',{type:'create',name:'A',ftp:200,rider:'maya'},0);
    expect(r.players[0]?.rider).toBe('maya');
    expect(apply(r,'b',{type:'join',name:'B',ftp:200,rider:'police'},0).players[1]?.rider).toBeUndefined();
  });
});
