import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PresentationTelemetry } from '../../src/services/multiplayer/presentation-telemetry';
import type { MatchTelemetrySample } from '../../src/services/multiplayer/match-telemetry';
import type { MatchPlayer } from '../../src/services/multiplayer/sprint-match';

const start = 10_000;
const rpc: MatchPlayer = { id: 'peer', at: 11_000, power: 180, cadence: 80, speed: 25, distances: [10] };
const newer: MatchTelemetrySample = { sender: 'peer', at: 11_500, power: 300, cadence: 95, speed: 30 };
const cache = () => new PresentationTelemetry(start, 'self', ['self', 'peer', 'other']);

describe('MP-04d2 presentation-only telemetry', () => {
  it('uses a fresh newer peer sample and leaves RPC distances untouched', () => {
    const c = cache(); c.accept(newer, 100);
    expect(c.select(rpc, 11_600, 150)).toEqual(newer);
    expect(rpc.distances).toEqual([10]);
    expect(rpc.power).toBe(180);
  });
  it('keeps RPC without telemetry or before the first official peer sample', () => {
    const c = cache(); expect(c.select(rpc, 11_600, 150)).toBe(rpc);
    c.accept(newer, 100); expect(c.select(undefined, 11_600, 150)).toBeUndefined();
  });
  it('prefers RPC at equal or newer server sample time', () => {
    const c = cache(); c.accept(newer, 100);
    for (const at of [11_500, 11_600]) {
      const current = { ...rpc, at };
      expect(c.select(current, 11_700, 150)).toBe(current);
    }
  });
  it('falls back after 2 seconds in either clock domain', () => {
    const c = cache(); c.accept(newer, 100);
    expect(c.select(rpc, 13_499, 2099)).toEqual(newer);
    expect(c.select(rpc, 13_500, 200)).toBe(rpc);
    expect(c.select(rpc, 11_600, 2100)).toBe(rpc);
  });
  it('rejects future, invalid and pre-start clocks', () => {
    const c = cache(); c.accept(newer, 100);
    expect(c.select(rpc, 11_000, 150)).toEqual(newer);
    expect(c.select(rpc, 10_999, 150)).toBe(rpc);
    expect(c.select(rpc, 11_600, 99)).toBe(rpc);
    expect(c.select(rpc, NaN, 150)).toBe(rpc);
    expect(c.select(rpc, 9999, 150)).toBe(rpc);
  });
  it('does not refresh old or duplicated telemetry', () => {
    const c = cache(); c.accept(newer, 100);
    c.accept({ ...newer, at: 11_400, power: 1 }, 2000);
    c.accept({ ...newer, power: 2 }, 2000);
    expect(c.select(rpc, 11_600, 2000)).toEqual(newer);
    expect(c.select(rpc, 11_700, 2100)).toBe(rpc);
  });
  it('ignores self, unknown and pre-match samples and isolates peers', () => {
    const c = cache();
    c.accept({ ...newer, sender: 'self' }, 100);
    c.accept({ ...newer, sender: 'unknown' }, 100);
    c.accept({ ...newer, at: start-1 }, 100);
    expect(c.select(rpc, 11_600, 150)).toBe(rpc);
    for (const id of ['self', 'unknown']) {
      const p = { ...rpc, id }; expect(c.select(p, 11_600, 150)).toBe(p);
    }
    c.accept({ ...newer, sender: 'other' }, 100);
    expect(c.select(rpc, 11_600, 150)).toBe(rpc);
    expect(c.select({ ...rpc, id: 'other' }, 11_600, 150)).toEqual({ ...newer, sender: 'other' });
    expect(cache().select(rpc, 11_600, 150)).toBe(rpc);
  });
  it('preserves explicit missing values instead of mixing sample timestamps', () => {
    const c = cache(); const missing = { ...newer, power: null, cadence: null };
    c.accept(missing, 100); expect(c.select(rpc, 11_600, 150)).toEqual(missing);
  });
});

describe('Sprint 8 traffic regression, independent of scenery', () => {
  for (const file of ['sprint8-view.ts', 'multiplayer-sprint.ts']) {
    it(`${file} has no traffic renderer or simulation`, () => {
      const code = readFileSync(resolve(process.cwd(), 'src/ui', file), 'utf8');
      expect(code).not.toMatch(/\b(?:createOncomingTraffic|roadTrafficAllowed|traffic\s*\.)|oncoming-traffic|road-traffic/);
      expect(code).toContain('drawScenery(');
    });
  }
});
