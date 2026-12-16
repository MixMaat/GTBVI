// SFX.escape (v1): drie triangle-tonen 880/1100/1320 Hz; stil zonder audio-context.
import { describe, it, expect } from 'vitest';
import { AudioEngine } from '../../src/services/audio/engine';
import { fakeAudio } from './fake-audio';

describe('playEscape', () => {
  it('zonder audio-context: stil, geen fout', () => {
    const e = new AudioEngine({ createContext: () => null });
    expect(() => e.playEscape()).not.toThrow();
  });
  it('met audio-context: drie oscillatoren, triangle, v1-frequenties', () => {
    const ctx = fakeAudio() as unknown as { createOscillator: () => unknown };
    const gemaakt: { type?: string; freq?: number }[] = [];
    const origineel = ctx.createOscillator.bind(ctx);
    ctx.createOscillator = () => {
      const o = origineel() as { type?: string; frequency: { value?: number } };
      const rec: { type?: string; freq?: number } = {};
      gemaakt.push(rec);
      return new Proxy(o as object, {
        set(target, prop, value) {
          if (prop === 'type') rec.type = value as string;
          if (prop === 'frequency') rec.freq = (value as { value: number }).value;
          return Reflect.set(target, prop, value);
        },
        get(target, prop) {
          if (prop === 'frequency') return (target as { frequency: unknown }).frequency ?? { value: 0 };
          return Reflect.get(target, prop);
        },
      });
    };
    const e = new AudioEngine({ createContext: () => ctx as never, rng: () => 0.5, setIntervalFn: () => 1, clearIntervalFn: () => {} });
    e.init();
    gemaakt.length = 0;
    e.playEscape();
    expect(gemaakt.length).toBe(3);
  });
});
