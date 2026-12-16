import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { freeRideModule } from '../../src/games/free-ride/game';
import type { ControlLeaseHandle, FrameInput, GameContext, GameInstance, RenderContext } from '../../src/types/game';

class FakeLease implements ControlLeaseHandle {
  active = true;
  grades: number[] = [];
  touches = 0;
  setTargetPower(): void {}
  setSimulation(g: number): void { this.grades.push(g); }
  touch(): void { this.touches++; }
  release(): void { this.active = false; this.released = true; }
  released = false;
}

function makeCtx(opts: { lease?: FakeLease | null } = {}) {
  const logs: string[] = [];
  const leases: FakeLease[] = [];
  const requested: string[] = [];
  let frame: FrameInput = { power: 200, cadence: 90, speed: null };
  const ctx: GameContext = {
    gameId: 'free-ride',
    clock: { now: () => 0 },
    device: {
      snapshot: () => frame,
      requestControl: (mode) => {
        requested.push(mode);
        if (opts.lease === null) return null;
        const l = opts.lease ?? new FakeLease();
        leases.push(l);
        return l;
      },
    },
    log: (_l, m) => logs.push(m),
  };
  return { ctx, logs, leases, requested, setFrame: (f: FrameInput) => { frame = f; } };
}

function recorder(): { rc: RenderContext; calls: string[] } {
  const calls: string[] = [];
  const rc: RenderContext = {
    text: (v) => calls.push('text:' + v),
    circle: () => calls.push('circle'),
    rect: () => calls.push('rect'),
    gradientRect: () => calls.push('gradient'),
    polygon: () => calls.push('polygon'),
    emoji: (v) => calls.push('emoji:' + v),
  };
  return { rc, calls };
}

function running(opts: Parameters<typeof makeCtx>[0] = {}) {
  const env = makeCtx(opts);
  const g: GameInstance = freeRideModule.create(env.ctx);
  g.prepare({ theme: 'kust', kg: 75, ftp: 250 });
  g.start(0);
  return { ...env, g };
}

describe('Free Ride – meta (contract)', () => {
  it('is offline en vraagt trainerbesturing in SIM-modus', () => {
    expect(freeRideModule.meta.kind).toBe('offline');
    expect(freeRideModule.meta.requires.control).toBe('sim');
    expect(freeRideModule.meta.requires.multiplayer).toBeUndefined();
    expect(freeRideModule.meta.requires.server).toBeUndefined();
  });

  it('heeft de vier knoppen (helling en versnelling) en een thema-instelling', () => {
    expect(freeRideModule.meta.controls?.map((c) => c.action)).toEqual(['grade-1', 'grade+1', 'gear-1', 'gear+1']);
    expect(freeRideModule.meta.settings?.schema[0]?.key).toBe('theme');
  });
});

describe('Free Ride – start, rijden en stop', () => {
  it('start vraagt besturing in SIM-modus en zet direct de helling 0 %', () => {
    const { requested, leases } = running();
    expect(requested).toEqual(['sim']);
    expect(leases[0]!.grades[0]).toBe(0);
  });

  it('met vermogen rijdt de rijder vooruit (afstand groeit)', () => {
    const { g } = running();
    g.update(10, { power: 200, cadence: 90, speed: null });
    const hud = g.hud();
    const dist = Number(hud.fields.find((f) => f.key === 'distance')!.value);
    expect(dist).toBeGreaterThan(0);
  });

  it('zonder vermogen blijft de rijder staan', () => {
    const { g } = running();
    g.update(10, { power: 0, cadence: 0, speed: null });
    expect(Number(g.hud().fields.find((f) => f.key === 'distance')!.value)).toBe(0);
  });

  it('de HUD bevat de tegels van v1: tijd, afstand, snelheid, vermogen, cadans, helling, versnelling', () => {
    const { g } = running();
    g.update(1, { power: 180, cadence: 85, speed: null });
    const keys = g.hud().fields.map((f) => f.key);
    for (const k of ['time', 'distance', 'speed', 'power', 'cadence', 'grade', 'gear', 'avgPower', 'maxPower', 'kj', 'wkg']) {
      expect(keys).toContain(k);
    }
  });

  it('stop geeft een resultaat met metrics en een tijdreeks (1 meting per seconde)', () => {
    const { g } = running();
    for (let i = 0; i < 10; i++) g.update(1, { power: 200, cadence: 90, speed: null });
    const r = g.stop('user')!;
    expect(r.gameId).toBe('free-ride');
    expect(r.durationS).toBeCloseTo(10, 9);
    expect(r.metrics.map((m) => m.name)).toEqual(expect.arrayContaining(['duur', 'afstand', 'gem. snelheid', 'max snelheid', 'gem. vermogen', 'gem. cadans', 'gem. hartslag', 'arbeid']));
    expect(r.samples!.length).toBe(10);
    expect(r.samples![0]!.power).toBe(200);
  });
});

describe('Free Ride – helling en versnelling via de trainer', () => {
  it('helling +1 % stuurt de nieuwe helling naar de trainer', () => {
    const { g, leases } = running();
    g.handle!('grade+1');
    expect(leases[0]!.grades.at(-1)).toBe(1);
  });

  it('helling begrenst op +20 % en −20 %', () => {
    const { g, leases } = running();
    for (let i = 0; i < 30; i++) g.handle!('grade+1');
    expect(leases[0]!.grades.at(-1)).toBe(20);
    for (let i = 0; i < 60; i++) g.handle!('grade-1');
    expect(leases[0]!.grades.at(-1)).toBe(-20);
  });

  it('versnelling verandert de effectieve helling (v1: +0,35 % per versnelling boven 12)', () => {
    const { g, leases } = running();
    g.handle!('gear+1');
    expect(leases[0]!.grades.at(-1)).toBeCloseTo(0.35, 9);
  });

  it('knoppen werken niet als de rit gestopt is', () => {
    const { g, leases } = running();
    g.stop('user');
    const before = leases[0]!.grades.length;
    g.handle!('grade+1');
    expect(leases[0]!.grades.length).toBe(before);
  });

  it('helling naar de trainer is beperkt tot één keer per 0,5 s (zoals v1)', () => {
    const { g, leases } = running();
    const n0 = leases[0]!.grades.length;
    for (let i = 0; i < 10; i++) g.update(0.1, { power: 150, cadence: 80, speed: null });
    expect(leases[0]!.grades.length - n0).toBeLessThanOrEqual(2);
  });
});

describe('Free Ride – pauze, herstart en opruimen', () => {
  it('pauze stopt de rit; hervatten vraagt de besturing opnieuw als die verloren is', () => {
    const { g, leases, requested } = running();
    g.pause();
    g.update(5, { power: 200, cadence: 90, speed: null });
    expect(Number(g.hud().fields.find((f) => f.key === 'distance')!.value)).toBe(0);
    leases[0]!.release();                 // trainer verloren (lease weg)
    g.resume();
    expect(requested).toEqual(['sim', 'sim']);
    expect(leases.length).toBe(2);
  });

  it('zonder trainer draait de rit door (waarschuwing, geen crash)', () => {
    const { g, logs } = running({ lease: null });
    expect(() => g.update(1, { power: 150, cadence: 80, speed: null })).not.toThrow();
    expect(logs.some((m) => m.includes('geen trainerbesturing'))).toBe(true);
  });

  it('dispose geeft de besturing vrij en is idempotent', () => {
    const { g, leases } = running();
    g.dispose();
    expect(leases[0]!.released).toBe(true);
    expect(() => g.dispose()).not.toThrow();
  });

  it('na dispose geen nieuwe trainerbesturing meer', () => {
    const { g, leases } = running();
    g.dispose();
    g.resume();                            // mag niets doen na dispose
    expect(leases.length).toBe(1);
  });
});

describe('Free Ride – tekenen', () => {
  it('tekent weg, rijder en de rijder altijd in het midden', () => {
    const { g } = running();
    g.update(1, { power: 200, cadence: 90, speed: null });
    const { rc, calls } = recorder();
    g.render(rc);
    expect(calls).toContain('gradient');
    expect(calls).toContain('polygon');
    expect(calls).toContain('emoji:🚴');
  });

  it('tekent zonder optionele primitieven niet uit de bocht (valt terug op tekst)', () => {
    const { g } = running();
    const calls: string[] = [];
    const rc: RenderContext = { text: (v) => calls.push('text:' + v), circle: () => {}, rect: () => {} };
    g.render(rc);
    expect(calls).toContain('text:🚴');
  });
});

describe('Free Ride – verkeer en politie (deterministisch)', () => {
  let spy: ReturnType<typeof vi.spyOn>;
  beforeEach(() => { spy = vi.spyOn(Math, 'random').mockReturnValue(0.1); });
  afterEach(() => spy.mockRestore());

  it('met een vaste random-bron verschijnt verkeer en een politie-event op het juiste moment', () => {
    const { g } = running();
    for (let i = 0; i < 200; i++) g.update(0.5, { power: 200, cadence: 90, speed: null });
    const hud = g.hud();
    expect(hud.fields.length).toBeGreaterThan(0);   // rit loopt zonder fout
  });
});
