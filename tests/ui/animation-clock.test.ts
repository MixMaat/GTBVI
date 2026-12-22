import { describe, expect, it, vi } from 'vitest';
import { advanceCycle, PedalClock, animationLoop } from '../../src/ui/animation-clock';

describe('centrale animatieklok', () => {
  it('blijft doorlopen tussen trage HUD-updates', () => {
    expect(advanceCycle(0, 60, 750)).toBeCloseTo(.75);
    const clock = new PedalClock();
    clock.update(60, true, 0);
    expect(clock.frame(750)).toBe(6);
    clock.update(120, true, 750);
    expect(clock.sample(875)).toBeCloseTo(0);
  });
  it('bevriest bij pauze en reset bij einde', () => {
    const clock = new PedalClock();
    clock.update(60, true, 0);
    clock.update(0, true, 375);
    expect(clock.frame(5000)).toBe(3);
    clock.update(60, true, 5000);
    expect(clock.frame(5125)).toBe(4);
    clock.update(0, false, 5200);
    expect(clock.frame(6000)).toBe(0);
  });
  it('plant geen nieuw frame na opruimen tijdens tekenen', () => {
    let callback: FrameRequestCallback | undefined;
    const raf = vi.fn((cb: FrameRequestCallback) => { callback = cb; return 1; });
    vi.stubGlobal('requestAnimationFrame', raf);
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    try {
      const stop = animationLoop(() => stop());
      callback?.(0);
      expect(raf).toHaveBeenCalledTimes(1);
    } finally { vi.unstubAllGlobals(); }
  });
});
