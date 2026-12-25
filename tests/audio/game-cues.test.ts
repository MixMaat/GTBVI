import { describe, it, expect } from 'vitest';
import { GameCues } from '../../src/services/audio/game-cues';
import { AudioEngine } from '../../src/services/audio/engine';
import { fakeAudio } from './fake-audio';
import { rivalDialogue } from '../../src/games/sprint8/rivals';
describe('6.20 audio en dialogen', () => {
  it('speelt aftelling, start en uitslag slechts eenmaal', () => {
    const c = new GameCues();
    expect(c.update('sprint8','prep',3)).toEqual(['count']);
    expect(c.update('sprint8','prep',3)).toEqual([]);
    expect(c.update('sprint8','prep',2)).toEqual(['count']);
    expect(c.update('sprint8','sprint',0)).toEqual(['start']);
    expect(c.update('sprint8','rest',0,{n:1,winnaar:'gelijk'})).toEqual(['draw']);
    expect(c.update('sprint8','rest',0,{n:1,winnaar:'gelijk'})).toEqual([]);
    c.reset();
    expect(c.update('sprint8','rest',0,{n:1,winnaar:'jij'})).toEqual(['win']);
  });
  it('FTP fasegeluiden zijn eenmalig', () => {
    const c = new GameCues();
    expect(c.update('ftp-test','warm',0)).toEqual([]);
    expect(c.update('ftp-test','ramp',0)).toEqual(['ramp']);
    expect(c.update('ftp-test','ramp',0)).toEqual([]);
    expect(c.update('ftp-test','busted',0)).toEqual(['busted']);
    expect(c.update('ftp-test','cool',0)).toEqual(['recover']);
  });
  it('respecteert mute en pauze', () => {
    const ctx = fakeAudio(); const a = new AudioEngine({createContext:()=>ctx});
    a.init(); const before = ctx.started;
    a.playGameCue('start'); expect(ctx.started-before).toBe(2);
    a.setMuted(true); a.playGameCue('win'); expect(ctx.started-before).toBe(2);
    a.setMuted(false); a.setPaused(true); a.playGameCue('win'); expect(ctx.started-before).toBe(2);
  });
  it('Dante heeft een afzonderlijke finaledialoog', () => {
    expect(rivalDialogue(7)).not.toEqual(rivalDialogue(8));
    expect(rivalDialogue(8)).toHaveLength(4);
  });
});
