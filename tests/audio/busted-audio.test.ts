import { it,expect,vi } from 'vitest';
import { AudioEngine,type RadioMedia } from '../../src/services/audio/engine';
import { fakeAudio } from './fake-audio';
it('stops music and plays the supplied effect once, without looping, honoring mute',()=>{
 const media:RadioMedia={loop:true,currentTime:4,volume:0,muted:false,play:vi.fn(async()=>{}),pause:vi.fn()};
 const make=vi.fn(()=>media);const engine=new AudioEngine({createContext:()=>fakeAudio(),createRadioMedia:make,setIntervalFn:()=>1,clearIntervalFn:()=>{}});
 engine.init();engine.startMusic();engine.setVolume(.6);engine.playBusted();
 expect(engine.isMusicPlaying).toBe(false);expect(make.mock.calls).toHaveLength(1);
 expect(make).toHaveBeenCalledWith(expect.stringContaining('assets/audio/busted.mp3'));
 expect(media.loop).toBe(false);expect(media.currentTime).toBe(0);expect(media.volume).toBe(.6);expect(media.play).toHaveBeenCalledTimes(1);
 engine.setMuted(true);expect(media.muted).toBe(true);engine.stopBusted();expect(media.pause).toHaveBeenCalledTimes(1);engine.dispose();
});
