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

it('viert ontsnapping vijf seconden zonder extra ritduur of verlies van max sterren', () => {
  const frame: FrameInput = { power: 250, cadence: 90, speed: 30 };
  const ctx: GameContext = { gameId:'vluchten', clock:{now:()=>0}, log(){}, device:{snapshot:()=>frame,requestControl:()=>({active:true,setTargetPower(){},setSimulation(){},touch(){},release(){}})} };
  const game = vluchten.create(ctx);
  game.prepare({duur:5,ftp:200}); game.start(0);
  const val = (key:string) => game.hud().fields.find(f=>f.key===key)?.value;
  for(let i=0;i<660;i++) game.update(.5,frame);
  expect(val('_escaped')).toBe(1); expect(val('_done')).toBe(0); expect(val('stars')).toBe(0);
  expect(val('resterend')).toBe('0:00'); expect(val('achtervolging')).toBe('5:00');
  const time = val('time'); const distance = val('distance');
  for(let i=0;i<9;i++) game.update(.5,frame);
  expect(val('_done')).toBe(0); game.update(.5,frame); expect(val('_done')).toBe(1);
  expect(val('time')).toBe(time); expect(val('distance')).toBe(distance);
  const result=game.stop('finished'); expect(result?.durationS).toBe(330);
  expect(result?.metrics.find(m=>m.name==='sterren')?.value).toBe(6);
});
