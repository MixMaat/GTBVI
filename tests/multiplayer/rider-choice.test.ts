import { describe, it, expect } from 'vitest';
import { riderId, riderIds, riderLabel, riderSheet, riderBadge } from '../../src/ui/rider-choice';
import { apply, newRoom } from '../../src/services/multiplayer/lobby';
describe('rider choice', () => {
  it('allows twelve civilian riders and rejects police', () => {
    expect(riderIds.length).toBe(12); expect(riderId('police')).toBe('player');
    for (const id of riderIds) expect(riderId(id)).toBe(id);
  });
  it('keeps PSV and AZ as distinct selectable appearances', () => {
    expect(riderLabel('az-female')).toBe('AZ-wielrenster');
    expect(riderSheet('az-female')).toContain('cyclist-az-female-pedals.webp');
    expect(riderSheet('psv-male')).toContain('cyclist-psv-male-pedals.webp');
    expect(riderSheet('psv-female')).toContain('cyclist-psv-female-pedals.webp');
    expect(riderBadge('az-female').style.backgroundImage).toContain('cyclist-az-female-pedals.webp');
  });
  it('stores the choice on the existing join command', () => {
    const r=apply(newRoom('ABC123','a','sprint8'),'a',{type:'create',name:'A',ftp:200,rider:'psv-male'},0);
    expect(r.players[0]?.rider).toBe('psv-male');
    expect(apply(r,'b',{type:'join',name:'B',ftp:200,rider:'psv-female'},0).players[1]?.rider).toBe('psv-female');
    expect(apply(r,'b',{type:'join',name:'B',ftp:200,rider:'az-female'},0).players[1]?.rider).toBe('az-female');
    expect(apply(newRoom('ABC123','a','sprint8'),'a',{type:'create',name:'A',ftp:200,rider:'az-female'},0).players[0]?.rider).toBe('az-female');
    expect(apply(r,'b',{type:'join',name:'B',ftp:200,rider:'police'},0).players[1]?.rider).toBeUndefined();
  });
});
