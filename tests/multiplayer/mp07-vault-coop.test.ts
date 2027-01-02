import { describe, it, expect } from 'vitest';
import { advanceCoopHost, freshCoopPair, CoopStopWindow } from '../../src/services/multiplayer/coop-progress';
import type { CoopReply } from '../../src/services/multiplayer/vault-coop';
import { VaultCombinationModel } from '../../src/games/vault/combination-model';
import type { VaultDifficulty } from '../../src/games/vault/preview-model';
const reply = (): CoopReply => ({ now: 10000, state: null, players: {
  power: { at: 9900, power: 150, cadence: null, choice: 2, stop: false },
  cadence: { at: 9950, power: null, cadence: 75, choice: 2, stop: false },
} });
const pair = () => freshCoopPair(reply(), 'power', 'cadence', 100)!;
function playing() { const m = new VaultCombinationModel(200, () => 0); m.advance(40); return m; }

describe('MP-07 Co-op progress and stop confirmation', () => {
  it('uses the role assignment, including zero and no irrelevant metric', () => {
    const r=reply(); r.players.power!.power=0; r.players.cadence!.cadence=0;
    expect(freshCoopPair(r,'power','cadence',100)).toEqual({ watts:0,rpm:0,powerChoice:2,cadenceChoice:2 });
    expect(freshCoopPair(r,'cadence','power',100)).toBeNull();
  });
  it('rejects missing players, stopped players and missing or invalid required measurements', () => {
    for (const value of [null,NaN,Infinity,-1]) {const r=reply();r.players.power!.power=value;expect(freshCoopPair(r,'power','cadence',0)).toBeNull();}
    const r=reply(); r.players.cadence!.stop=true; expect(freshCoopPair(r,'power','cadence',0)).toBeNull();
    delete r.players.cadence; expect(freshCoopPair(r,'power','cadence',0)).toBeNull();
    expect(freshCoopPair(null,'power','cadence',0)).toBeNull();
  });
  it('includes delivery and cache age and rejects future timestamps', () => {
    const r=reply(); expect(freshCoopPair(r,'power','cadence',1899)).not.toBeNull();
    expect(freshCoopPair(r,'power','cadence',1900)).toBeNull();
    r.players.power!.at=r.now+1; expect(freshCoopPair(r,'power','cadence',0)).toBeNull();
    expect(freshCoopPair(reply(),'power','cadence',Infinity)).toBeNull();
  });
  it('keeps the existing model exactly for normal fresh steps', () => {
    const actual=playing(), expected=playing();
    for(let i=0;i<35;i++){
      const p={...pair(),rpm:actual.target??65};
      advanceCoopHost(actual,1,p); expected.tick(1,p.watts,p.rpm);
    }
    expect(actual.remaining).toBe(expected.remaining);expect(actual.opening).toBe(expected.opening);
    expect(actual.money).toBe(expected.money);expect(actual.step).toBe(expected.step);
    expect(actual.money).toBeGreaterThan(0);
  });
  it('lets the clock continue without earning or advancing code when data is missing', () => {
    const m=playing(); advanceCoopHost(m,1,{...pair(),rpm:m.target??65});
    const before={time:m.remaining,money:m.money,opening:m.opening,step:m.step,progress:m.progress};
    advanceCoopHost(m,.75,null);
    expect(m.remaining).toBeCloseTo(before.time-.75);expect(m.money).toBe(before.money);
    expect(m.opening).toBe(before.opening);expect(m.step).toBe(before.step);expect(m.progress).toBe(before.progress);
  });
  it('does not backfill a delayed interval with a single valid sample', () => {
    const m=playing();const before=m.remaining;advanceCoopHost(m,2.4,pair());
    expect(m.remaining).toBeCloseTo(before-2.4);expect(m.money).toBe(0);expect(m.opening).toBe(0);expect(m.progress).toBe(0);
  });
  it('crosses phase boundaries during a gap without changing the existing phase durations', () => {
    const m=playing();m.remaining=.25;advanceCoopHost(m,1,null);
    expect(m.phase).toBe('closing');expect(m.remaining).toBeCloseTo(1.25);expect(m.money).toBe(0);
  });
  it('requires matching difficulty choices during recovery', () => {
    const m=playing();m.phase='recovery';m.remaining=30;
    advanceCoopHost(m,.25,{...pair(),powerChoice:3,cadenceChoice:0});expect(m.next).toBe(m.difficulty);
    advanceCoopHost(m,.25,{...pair(),powerChoice:3,cadenceChoice:3});expect(m.next).toBe(3 as VaultDifficulty);
  });
  it('keeps a completed model terminal even with fresh samples', () => {
    const m=playing();m.stop();advanceCoopHost(m,1,pair());advanceCoopHost(m,3,null);
    expect(m.phase).toBe('finished');expect(m.remaining).toBe(0);expect(m.money).toBe(0);
  });
  it('does not renew the stop window when another stop is requested', () => {
    const stop=new CoopStopWindow();expect(stop.expired(100000)).toBe(false);
    expect(stop.request(1000)).toBe(true);expect(stop.request(4500)).toBe(false);
    expect(stop.expired(5999)).toBe(false);expect(stop.expired(6000)).toBe(true);
  });
  it('does not change the singleplayer missing-data behaviour', () => {
    const m=playing();const before=m.remaining;m.tick(1,150,null);expect(m.remaining).toBe(before);
  });
});
