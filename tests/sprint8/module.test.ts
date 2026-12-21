// Sprint 8: spelmodule met een nep-trainerlease. ERG/SIM-aansturing, resultaat alleen na acht sprints, vrijgave.
import { describe, it, expect } from 'vitest';
import sprint8 from '../../src/games/sprint8/game';
import type { GameContext, FrameInput } from '../../src/types/game';

function ctxMetLease(beschikbaar = true) {
  const log = { targets: [] as number[], sims: [] as number[], touches: 0, releases: 0, warns: [] as string[] };
  const lease = {
    active: true,
    setTargetPower: (w: number) => { log.targets.push(w); },
    setSimulation: (g: number) => { log.sims.push(g); },
    touch: () => { log.touches++; },
    release: () => { log.releases++; lease.active = false; },
  };
  const ctx = {
    gameId: 'sprint8',
    clock: { now: () => 0 },
    device: { snapshot: () => ({ power: 0, cadence: 0, speed: null }), requestControl: () => (beschikbaar ? lease : null) },
    log: (_l: string, m: string) => { log.warns.push(m); },
  } as unknown as GameContext;
  return { ctx, log };
}
const frame = (cad: number, power = 0): FrameInput => ({ power, cadence: cad, speed: null });

describe('ERG', () => {
  it('stuurt het doel pas bij de voorbereiding, en daarna alleen bij wijziging', () => {
    const { ctx, log } = ctxMetLease();
    const g = sprint8.create(ctx);
    g.prepare({ kg: 75, ftp: 200, diff: 'normaal', mode: 'erg' });
    g.start(0);
    for (let i = 0; i < 141; i++) g.update(1, frame(100));
    expect(log.targets.length).toBe(1);
    expect(log.targets[0]).toBe(300);
  });
});

describe('SIM', () => {
  it('maximaal één commando per seconde', () => {
    const { ctx, log } = ctxMetLease();
    const g = sprint8.create(ctx);
    g.prepare({ kg: 75, ftp: 200, diff: 'normaal', mode: 'sim' });
    g.start(0);
    for (let i = 0; i < 20; i++) g.update(0.1, frame(100));    // 2 seconden
    expect(log.sims.length).toBeGreaterThanOrEqual(2);
    expect(log.sims.length).toBeLessThanOrEqual(3);
  });
});

describe('trainer en resultaat', () => {
  it('geen trainerverbinding: start niet, melding in het logboek', () => {
    const { ctx, log } = ctxMetLease(false);
    const g = sprint8.create(ctx);
    g.prepare({ kg: 75, ftp: 200, diff: 'normaal', mode: 'erg' });
    g.start(0);
    g.update(1, frame(100));
    expect(log.targets).toEqual([]);
    expect(log.warns.length).toBe(1);
    expect(g.hud().fields.find((f) => f.key === '_fout')?.value).toBe(1);
  });
  it('afbreken (user) of verlies (disconnect) geeft nooit een resultaat', () => {
    const { ctx } = ctxMetLease();
    const g = sprint8.create(ctx);
    g.prepare({ kg: 75, ftp: 200, diff: 'normaal', mode: 'erg' });
    g.start(0);
    for (let i = 0; i < 300; i++) g.update(1, frame(100));
    expect(g.stop('user')).toBeNull();
    expect(g.stop('disconnect')).toBeNull();
    expect(g.stop('unfinished')).toBeNull();
  });
  it('onvolledige run (niet acht sprints) levert geen resultaat op, ook niet bij finished', () => {
    const { ctx } = ctxMetLease();
    const g = sprint8.create(ctx);
    g.prepare({ kg: 75, ftp: 200, diff: 'normaal', mode: 'erg' });
    g.start(0);
    for (let i = 0; i < 300; i++) g.update(1, frame(100));
    expect(g.stop('finished')).toBeNull();
  });
  it.each([[1, 4], [1.5, 8]])('volledige run op factor %s: %s gewonnen sprints', (factor, gewonnen) => {
    const { ctx } = ctxMetLease();
    const g = sprint8.create(ctx);
    g.prepare({ kg: 75, ftp: 200, diff: 'normaal', mode: 'erg' });
    g.start(0);
    for (let t = 0; t < 1400 && g.hud().fields.find((f) => f.key === '_done')?.value !== 1; t++) {
      const doel = Number(g.hud().fields.find((f) => f.key === 'doel')?.value ?? 0);
      g.update(1, frame(100, Math.ceil(doel * factor) + 1));
    }
    expect(g.hud().fields.find((f) => f.key === '_done')?.value).toBe(1);
    const r = g.stop('finished');
    expect(r).not.toBeNull();
    expect(r!.gameId).toBe('sprint8');
    expect(r!.metrics.find((m) => m.name === 'SPRINTS GEHAALD')?.value).toBe(gewonnen);
    expect(r!.metrics.find((m) => m.name === 'titel')?.unit).toBeDefined();
  });
  it('dispose geeft de lease één keer vrij en stuurt geen extra commando', () => {
    const { ctx, log } = ctxMetLease();
    const g = sprint8.create(ctx);
    g.prepare({ kg: 75, ftp: 200, diff: 'normaal', mode: 'erg' });
    g.start(0);
    g.dispose();
    g.dispose();
    expect(log.releases).toBe(1);
  });
});
