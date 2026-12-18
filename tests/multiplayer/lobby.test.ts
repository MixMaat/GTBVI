import { describe, it, expect } from 'vitest';
import { apply, newRoom } from '../../src/services/multiplayer/lobby';
describe('lobby', () => {
  it('host, ready, countdown en verlies trainer', () => {
    let r = newRoom('ABC123','a','sprint8');
    r = apply(r,'a',{type:'create',name:'A',ftp:200},0);
    r = apply(r,'b',{type:'join',name:'B',ftp:250},0);
    expect(() => apply(r,'c',{type:'join',name:'C',ftp:200},0)).toThrow();
    expect(() => apply(r,'a',{type:'start'},0)).toThrow();
    for (const id of ['a','b']) r = apply(r,id,{type:'trainer',trainer:'simulator'},0);
    for (const id of ['a','b']) r = apply(r,id,{type:'ready',ready:true},0);
    expect(() => apply(r,'b',{type:'start'},0)).toThrow();
    r = apply(r,'a',{type:'start'},100); expect(r.startsAt).toBe(5100);
    r = apply(r,'b',{type:'trainer',trainer:'none'},200); expect(r.startsAt).toBeNull(); expect(r.players.every(p => !p.ready)).toBe(true);
  });
  it('hostinstellingen en simulatorbeleid', () => {
    let r = newRoom('ABC123','a','vluchten'); r = apply(r,'a',{type:'create',name:'A',ftp:200},0); r = apply(r,'b',{type:'join',name:'B',ftp:200},0);
    expect(() => apply(r,'b',{type:'settings',settings:{...r.settings,simulator:false}},0)).toThrow();
    r = apply(r,'a',{type:'settings',settings:{...r.settings,simulator:false}},0); r = apply(r,'b',{type:'trainer',trainer:'simulator'},0);
    expect(() => apply(r,'b',{type:'ready',ready:true},0)).toThrow();
    r = apply(r,'a',{type:'leave'},0); expect(r.host).toBe('b');
  });
});
