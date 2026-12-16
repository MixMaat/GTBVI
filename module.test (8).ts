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
    expect(game.hud().fields.some((f) => f.key === 'energy')).toBe(true);
    expect(() => game.render({ text() {}, circle() {}, rect() {} })).not.toThrow();
    game.pause(); game.resume(); game.stop('user'); game.dispose(); game.dispose();
    expect(released).toBe(true);
  });
});
