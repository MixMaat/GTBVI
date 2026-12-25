import { describe, it, expect } from 'vitest';
import { apply, newRoom, roleFor } from '../../src/services/multiplayer/lobby';
describe('vault lobby', () => {
  it('assigns complementary roles and preserves guest role on host departure', () => {
    let r = newRoom('ABC123','a','vault-coop');
    r = apply(r,'a',{type:'create',name:'A',ftp:200,hostRole:'cadence'},0);
    r = apply(r,'b',{type:'join',name:'B',ftp:250},0);
    expect(roleFor(r,'a')).toBe('cadence'); expect(roleFor(r,'b')).toBe('power');
    r = apply(r,'a',{type:'leave'},0); expect(roleFor(r,'b')).toBe('power');
  });
  it('requires both players ready and assigns versus roles', () => {
    let r = apply(newRoom('ABC123','a','vault-versus'),'a',{type:'create',name:'A',ftp:200,hostRole:'guard'},0);
    r = apply(r,'b',{type:'join',name:'B',ftp:250},0);
    expect(roleFor(r,'b')).toBe('cracker');
    expect(() => apply(r,'a',{type:'start'},0)).toThrow();
    for (const id of ['a','b']) r = apply(r,id,{type:'trainer',trainer:'simulator'},0);
    for (const id of ['a','b']) r = apply(r,id,{type:'ready',ready:true},0);
    expect(apply(r,'a',{type:'start'},100).startsAt).toBe(5100);
  });
});
