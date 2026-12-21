import { describe, expect, it } from 'vitest';
import vluchten from '../../src/games/vluchten/game';
import type { GameContext, FrameInput } from '../../src/types/game';

describe('Vluchten-module', () => {
  it('voldoet aan de lifecycle en ruimt de trainerlease op', () => {
    let released = false;
    const frame: FrameInput = { power: 150, cadence: 90, speed: 30 };
    const ctx: GameContext = {
      gameId: 'vluchten', clock: { now: () => 0 },
      device: { snapshot: () => frame, requestControl: () => ({
        setTargetPower() {}, setSimulation() {}, touch() {}, release() { released = true; }, get active() { return !released; },
      }) },
      log() {},
    };
    const game = vluchten.create(ctx);
    game.prepare({ mode: 'sim', moeilijkheid: 'normaal', ftp: 200, kg: 75 });
    game.start(0); game.update(0.1, frame);
    expect(game.hud().fields.some((f) => f.key === '_energy')).toBe(true);
    expect(game.hud().fields.find(f => f.key === '_bericht')?.value).toEqual(expect.any(String));
    expect(game.hud().fields.find(f => f.key === '_bericht')?.value).not.toBe('');
    if (!game.handle) throw new Error('Vluchten mist versnellingsbediening');
    game.handle('gear+1'); expect(game.hud().fields.find(f=>f.key==='_gear')?.value).toBe(13);
    game.handle('gear-1'); expect(game.hud().fields.find(f=>f.key==='_gear')?.value).toBe(12);
    expect(game.hud().fields.some(f=>['energy','adrenaline','rookbom'].includes(f.key))).toBe(false);
    expect(() => game.render({ text() {}, circle() {}, rect() {} })).not.toThrow();
    game.pause(); game.resume(); game.stop('user'); game.dispose(); game.dispose();
    expect(released).toBe(true);
  });
});
