import { describe, expect, it } from 'vitest';
import { SprintRpcPacer, sprintRpcDelay, type SprintRpcTiming } from '../../src/services/multiplayer/sprint-rpc-delay';
import { PresentationTelemetry } from '../../src/services/multiplayer/presentation-telemetry';
import { SprintRoadMarkers, sprintMarkerTop, SPRINT_MARKER_EVENTS } from '../../src/ui/sprint-road-markers';

const good: SprintRpcTiming = { elapsedMs: 20000, roundTripMs: 57, ownAgeMs: 0, peerAgeMs: 250,
  localSamplePresent: true, realtimeFresh: true, resultsCurrent: true };
const W = 1280, BAND = 16, FRONT = 566;

describe('MP-04d3b: quiet Sprint RPC pacing', () => {
  it('only increases the quiet delay after three consecutive eligible replies', () => {
    const p = new SprintRpcPacer();
    expect([p.next(good), p.next(good), p.next(good), p.next(good)]).toEqual([500, 500, 800, 800]);
    expect(p.next({ ...good, realtimeFresh: false })).toBe(500);
    expect([p.next(good), p.next(good), p.next(good)]).toEqual([500, 500, 800]);
    p.reset(); expect(p.next(good)).toBe(500);
  });
  it('protects all eight scoring intervals and their approach and exit', () => {
    for (let i = 0; i < 8; i++) {
      const start = 150000 + i * 120000;
      for (let t = start - 5000; t <= start + 35000; t += 250) expect(sprintRpcDelay({ ...good, elapsedMs: t })).toBe(500);
      expect(sprintRpcDelay({ ...good, elapsedMs: start - 5800 })).toBe(500);
      expect(sprintRpcDelay({ ...good, elapsedMs: start + 36000 })).toBe(800);
    }
  });
  it('falls back for stale, missing, slow, invalid or unfinished official data', () => {
    for (const patch of [{ elapsedMs: 4999 }, { elapsedMs: 1165000 }, { roundTripMs: 251 }, { ownAgeMs: 500 },
      { peerAgeMs: 1500 }, { peerAgeMs: -1 }, { peerAgeMs: Infinity }, { elapsedMs: NaN },
      { localSamplePresent: false }, { realtimeFresh: false }, { resultsCurrent: false }]) {
      expect(sprintRpcDelay({ ...good, ...patch })).toBe(500);
    }
    expect(sprintRpcDelay(good)).toBe(800);
  });
  it('recognises independently fresh peer telemetry without replacing newer RPC data', () => {
    const c = new PresentationTelemetry(1000, 'me', ['me', 'peer']);
    const rpc = { id: 'peer', at: 2050, power: 180, cadence: 80, speed: 40, distances: [] };
    c.accept({ sender: 'peer', at: 2000, power: 190, cadence: 81, speed: 41 }, 100);
    expect(c.hasFreshPeer('peer', 2100, 200)).toBe(true);
    expect(c.select(rpc, 2100, 200)).toBe(rpc);
    expect(c.hasFreshPeer('peer', 4000, 200)).toBe(false);
    expect(c.hasFreshPeer('peer', 2100, 2100)).toBe(false);
    expect(c.hasFreshPeer('me', 2100, 200)).toBe(false);
    expect(c.hasFreshPeer('unknown', 2100, 200)).toBe(false);
  });
});

describe('MP-04d3b: Sprint road markers', () => {
  it('clips all fourteen environments to the rideable road below the crowd', () => {
    const deep = ['philips-stadion', 'az-stadion', 'de-kuip', 'colosseum'];
    const normal = ['vice-city','ocean-drive','suburbia','eindhoven','holland','alkmaar','italy','france','roubaix','rotterdam'];
    for (const env of deep) expect(sprintMarkerTop(env, 300, 250)).toBe(371);
    for (const env of normal) expect(sprintMarkerTop(env, 300, 250)).toBe(301);
  });
  it('keeps a stripe locked to road displacement even during cadence changes and at a timed crossing', () => {
    const m = new SprintRoadMarkers();
    m.advance(144, 0, 144, FRONT, BAND);
    m.advance(145, 120, 145, FRONT, BAND);
    let last = m.advance(146, 240, 146, FRONT, BAND);
    let x = m.positions(W, BAND)[0]!;
    expect(x).toBeCloseTo(FRONT-4*120);
    for (let t = 147; t <= 150; t++) {
      const next = m.advance(t, 240+(t-146)*500, t, FRONT, BAND);
      const nx = m.positions(W, BAND)[0]!;
      expect(nx-x).toBeCloseTo(next-last);
      last = next; x = nx;
    }
    expect(x).toBeCloseTo(FRONT);
    const next = m.advance(150.25, 2340, 150.25, FRONT, BAND);
    expect(m.positions(W, BAND)[0]! - x).toBeCloseTo(next - last);
    expect(next-last).toBeCloseTo(100);
  });
  it('renders all sixteen timed boundaries for varying cadence', () => {
    const m = new SprintRoadMarkers();
    let raw = 0;
    for (let t = 0; t <= 1020; t += .25) {
      raw += (t % 2 < 1 ? 180 : 420) * .25;
      m.advance(t, raw, t, FRONT, BAND);
      if (SPRINT_MARKER_EVENTS.includes(t)) expect(m.positions(W, BAND).some(x => Math.abs(x-FRONT)<1e-6)).toBe(true);
    }
    expect(SPRINT_MARKER_EVENTS).toHaveLength(16);
  });
  it('does not duplicate a marker on repeated frames or reverse after a clock correction', () => {
    const m = new SprintRoadMarkers();
    m.advance(145, 0, 145, FRONT, BAND);
    const a = m.advance(146, 120, 146, FRONT, BAND);
    const x = m.positions(W, BAND)[0]!;
    expect(m.advance(146, 120, 146, FRONT, BAND)).toBe(a);
    expect(m.positions(W, BAND)).toEqual([x]);
    expect(m.advance(145.9, 130, 146.1, FRONT, BAND)).toBe(a);
    expect(m.positions(W, BAND)).toEqual([x]);
    m.advance(0, 0, 0, FRONT, BAND);
    expect(m.positions(W, BAND)).toEqual([]);
  });
  it('uses the stadium floor clip for the actual drawing and restores canvas state', () => {
    const m = new SprintRoadMarkers();
    m.advance(145, 0, 145, FRONT, BAND); m.advance(146, 120, 146, FRONT, BAND);
    const rects: number[][] = []; let saves=0, restores=0, clips=0;
    const g = { save:()=>{saves++;}, restore:()=>{restores++;}, beginPath:()=>{},
      rect:(...a:number[])=>{rects.push(a);}, clip:()=>{clips++;},
      fillRect:(...a:number[])=>{rects.push(a);}, strokeRect:(...a:number[])=>{rects.push(a);} } as unknown as CanvasRenderingContext2D;
    m.draw(g,'de-kuip',W,300,250,BAND);
    expect([saves,restores,clips]).toEqual([1,1,1]);
    expect(rects).toHaveLength(14);
    expect(rects.every(r => r[1]! >= 371 && r[1]!+r[3]! <= 550+1e-8)).toBe(true);
  });
});
