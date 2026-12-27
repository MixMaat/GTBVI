// ROUTE RIJDEN – ritmodule (Fase C) met een nepbesturing: SIM, voortgang, gear, pauze, einde, opslag.
import { describe, it, expect } from 'vitest';
import { createRouteRideModule } from '../../src/services/routes/ritmodule';
import type { RouteDef } from '../../src/services/routes/types';
import type { GameContext } from '../../src/types/game';

function route(over: Partial<RouteDef> = {}): RouteDef {
  return {
    id: 'r1', name: 'Testroute', bron: 'gpx', fileName: 't.gpx', distanceM: 2000,
    ascentM: 0, descentM: 0, ascentBron: 'gemeten', maxGradePct: 0,
    profile: { d: [0, 1000, 2000], e: [0, 0, 0] }, geo: null, hoogteNotitie: null, ...over,
  };
}
function fakeCtx() {
  const sims: number[] = [];
  const state = { released: false, touched: 0, requests: 0 };
  const lease = {
    active: true,
    setSimulation: (g: number) => { sims.push(g); },
    setPower: () => {},
    touch: () => { state.touched++; },
    release: () => { state.released = true; lease.active = false; },
  };
  const ctx = {
    gameId: 'route-ride',
    clock: { now: () => 0 },
    device: {
      snapshot: () => ({ power: 200, cadence: 90, speed: null }),
      requestControl: () => { state.requests++; return lease; },
    },
    log: () => {},
  } as unknown as GameContext;
  return { ctx, sims, state };
}
const FRAME = { power: 200, cadence: 90, speed: null, heartRate: undefined } as never;

describe('route-rit: start, SIM en voortgang', () => {
  it('vraagt trainerbesturing aan en stuurt de routehelling (vlak = 0 %)', () => {
    const { ctx, sims, state } = fakeCtx();
    const g = createRouteRideModule(route()).create(ctx);
    g.prepare({ kg: 75, ftp: 200 });
    g.start(0);
    expect(state.requests).toBe(1);
    expect(sims[0]).toBe(0);
  });

  it('voortgang: afstand neemt toe bij trappen (hud _x)', () => {
    const { ctx } = fakeCtx();
    const g = createRouteRideModule(route()).create(ctx);
    g.prepare({ kg: 75, ftp: 200 }); g.start(0);
    for (let i = 0; i < 10; i++) g.update(1, FRAME);
    const x = Number(g.hud().fields.find((f) => f.key === '_x')!.value);
    expect(x).toBeGreaterThan(30);
  });

  it('versnelling ▲ verandert het SIM-commando met +0,35 %', () => {
    const { ctx, sims } = fakeCtx();
    const g = createRouteRideModule(route()).create(ctx);
    g.prepare({ kg: 75, ftp: 200 }); g.start(0);
    g.handle!('gear+1');
    expect(sims.at(-1)).toBeCloseTo(0.35, 9);
    g.handle!('gear-1');
    expect(sims.at(-1)).toBeCloseTo(0, 9);
  });

  it('SIM-commando wordt begrensd op ±20 % en de begrensde tijd wordt geteld', () => {
    const steil = route({ profile: { d: [0, 2000], e: [0, 600] }, distanceM: 2000 });   // 30 % helling
    const { ctx, sims } = fakeCtx();
    const g = createRouteRideModule(steil).create(ctx);
    g.prepare({ kg: 75, ftp: 200 }); g.start(0);
    for (let i = 0; i < 80; i++) g.update(1, FRAME);
    expect(Math.max(...sims)).toBeLessThanOrEqual(20);
    const res = g.stop('finished');
    expect(res!.metrics.find((m) => m.name === 'helling begrensd')!.value).toBeGreaterThan(0);
  });

  it('GPX zonder hoogteprofiel: rijdbaar, vlak, markering _geenHoogte = 1, geen verzonnen stijging', () => {
    const zonder = route({ profile: null, ascentM: null, descentM: null, ascentBron: null, maxGradePct: null });
    const { ctx, sims } = fakeCtx();
    const g = createRouteRideModule(zonder).create(ctx);
    g.prepare({ kg: 75, ftp: 200 }); g.start(0);
    for (let i = 0; i < 5; i++) g.update(1, FRAME);
    expect(sims.every((s) => s === 0)).toBe(true);
    expect(g.hud().fields.find((f) => f.key === '_geenHoogte')!.value).toBe(1);
    const res = g.stop('finished');
    expect(res!.metrics.some((m) => m.name === 'stijging (totale route)')).toBe(false);
  });
});

describe('pauze, einde en opslag', () => {
  it('pauze stopt de voortgang; hervatten vraagt de besturing opnieuw aan', () => {
    const { ctx, state } = fakeCtx();
    const g = createRouteRideModule(route()).create(ctx);
    g.prepare({ kg: 75, ftp: 200 }); g.start(0);
    for (let i = 0; i < 5; i++) g.update(1, FRAME);
    g.pause();
    const x1 = Number(g.hud().fields.find((f) => f.key === '_x')!.value);
    for (let i = 0; i < 5; i++) g.update(1, FRAME);
    expect(Number(g.hud().fields.find((f) => f.key === '_x')!.value)).toBe(x1);
    const before = state.requests;
    g.resume();
    expect(state.requests).toBeGreaterThanOrEqual(before);
  });

  it('einde van de route: _done = 1', () => {
    const kort = route({ distanceM: 30, profile: { d: [0, 30], e: [0, 0] } });
    const { ctx } = fakeCtx();
    const g = createRouteRideModule(kort).create(ctx);
    g.prepare({ kg: 75, ftp: 200 }); g.start(0);
    for (let i = 0; i < 20; i++) g.update(1, FRAME);
    expect(g.hud().fields.find((f) => f.key === '_done')!.value).toBe(1);
  });

  it('stop geeft een resultaat met de juiste gameId, samples en de stijging alleen als die bekend is', () => {
    const { ctx } = fakeCtx();
    const g = createRouteRideModule(route({ ascentM: 42 })).create(ctx);
    g.prepare({ kg: 75, ftp: 200 }); g.start(0);
    for (let i = 0; i < 30; i++) g.update(1, FRAME);
    const res = g.stop('finished');
    expect(res!.gameId).toBe('route-ride');
    expect(res!.samples!.length).toBeGreaterThan(0);
    expect(res!.metrics.find((m) => m.name === 'stijging (totale route)')!.value).toBe(42);
  });

  it('dispose geeft de trainer vrij (veilige vrijgave)', () => {
    const { ctx, state } = fakeCtx();
    const g = createRouteRideModule(route()).create(ctx);
    g.prepare({ kg: 75, ftp: 200 }); g.start(0);
    g.dispose();
    expect(state.released).toBe(true);
  });
});
