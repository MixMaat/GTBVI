import { describe, it, expect } from 'vitest';
import { VaultPreviewModel, doorFrame, vaultScales } from '../../src/games/vault/preview-model';
describe('grafische kluisprototype',()=>{
 it('schaalt de vier moeilijkheden oplopend',()=>{expect(vaultScales).toEqual([.7,.8,.9,1]);});
 it('mapt alle 17 frames en begrenst invoer',()=>{expect(Array.from({length:17},(_,i)=>doorFrame(i*100/16))).toEqual(Array.from({length:17},(_,i)=>i));expect(doorFrame(-1)).toBe(0);expect(doorFrame(200)).toBe(16);});
 it('eenmalige warming-up, herstel, selectie en onbeperkte rondes',()=>{const m=new VaultPreviewModel();m.advance(40);expect(m.phase).toBe('vault');expect(m.remaining).toBe(75);m.alarms=2;m.close();expect(m.remaining).toBe(2);m.advance(3);expect(m.remaining).toBe(30);m.select(3);m.advance(31);expect(m.phase).toBe('vault');expect(m.remaining).toBe(120);expect(m.alarms).toBe(0);expect(m.round).toBe(2);m.advance(154);expect(m.round).toBe(3);expect(m.remaining).toBe(120);m.stop();m.advance(1000);expect(m.phase).toBe('finished');});
});
it('counts down after warmup without consuming vault time',()=>{const m=new VaultPreviewModel();m.advance(33);expect(m.phase).toBe('countdown');expect(m.remaining).toBe(7);m.advance(7);expect(m.phase).toBe('vault');expect(m.remaining).toBe(75);});
