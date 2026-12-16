// FTP-test: spelmodule met een nep-trainerlease. Controleert ramp, stopgedrag, resultaat en vrijgave.
import { describe, it, expect } from 'vitest';
import ftpTestModule from '../../src/games/ftp-test/game';
import type { GameContext, FrameInput } from '../../src/types/game';

function ctxMetLease(beschikbaar = true) {
  const log = { targets: [] as number[], touches: 0, releases: 0, warns: [] as string[] };
  const lease = {
    active: true,
    setTargetPower: (w: number) => { log.targets.push(w); },
    setSimulation: () => {},
    touch: () => { log.touches++; },
    release: () => { log.releases++; lease.active = false; },
  };
  const ctx = {
    gameId: 'ftp-test',
    clock: { now: () => 0 },
    device: { snapshot: () => ({ power: 0, cadence: 0, speed: null }), requestControl: () => (beschikbaar ? lease : null) },
    log: (_l: string, m: string) => { log.warns.push(m); },
  } as unknown as GameContext;
  return { ctx, log };
}

const frame = (cad: number, power = 150): FrameInput => ({ power, cadence: cad, speed: null });

function speel(seconden: number, cad: number, opts: { kg?: number; ftp?: number } = {}) {
  const { ctx, log } = ctxMetLease();
  const g = ftpTestModule.create(ctx);
  g.prepare({ kg: opts.kg ?? 75, ftp: opts.ftp ?? 200 });
  g.start(0);
  for (let i = 0; i < seconden; i++) g.update(1, frame(cad));
  return { g, log };
}

describe('ERG-ramp en trainer', () => {
  it('zet 100 W bij de start en +20 W op 60 s, alleen bij wijziging', () => {
    const { log } = speel(61, 90);
    expect(log.targets).toEqual([100, 120]);
  });
  it('vraagt de lease aan via de bestaande DeviceManager en houdt hem warm', () => {
    const { log } = speel(10, 90);
    expect(log.touches).toBeGreaterThan(0);
  });
  it('geen trainer: start niet, geen doelvermogen, melding in het logboek', () => {
    const { ctx, log } = ctxMetLease(false);
    const g = ftpTestModule.create(ctx);
    g.prepare({ kg: 75, ftp: 200 });
    g.start(0);
    g.update(1, frame(90));
    expect(log.targets).toEqual([]);
    expect(log.warns.length).toBe(1);
    expect(g.hud().fields.find((f) => f.key === '_done')?.value).toBe(0);
  });
});

describe('stopgedrag en resultaat', () => {
  it('handmatig afbreken (reason user) geeft geen resultaat', () => {
    const { g } = speel(180, 90);
    expect(g.stop('user')).toBeNull();
  });
  it('verbindingsverlies en achtergrond (disconnect/unfinished) geven geen resultaat', () => {
    expect(speel(180, 90).g.stop('disconnect')).toBeNull();
    expect(speel(180, 90).g.stop('unfinished')).toBeNull();
  });
  it('maximale duur bereikt: voltooid met FTP uit de laatste stap', () => {
    const { g } = speel(1200, 90);
    expect(g.hud().fields.find((f) => f.key === '_done')?.value).toBe(1);
    const r = g.stop('finished');
    expect(r).not.toBeNull();
    expect(r!.gameId).toBe('ftp-test');
    const ftp = r!.metrics.find((m) => m.name === 'FTP')!.value;
    expect(ftp).toBe(Math.round(0.75 * laatsteStap(1200)));
    expect(r!.metrics.find((m) => m.name === 'vorige FTP')!.value).toBe(200);
    expect(r!.metrics.find((m) => m.name === 'verschil')!.value).toBe(ftp - 200);
  });
  it('cadansstop na de eerste minuut: voltooid', () => {
    const { ctx } = ctxMetLease();
    const g = ftpTestModule.create(ctx);
    g.prepare({ kg: 75, ftp: 200 });
    g.start(0);
    for (let i = 0; i < 61; i++) g.update(1, frame(90));
    for (let i = 0; i < 6; i++) g.update(1, frame(40));
    expect(g.hud().fields.find((f) => f.key === '_done')?.value).toBe(1);
    expect(g.stop('finished')).not.toBeNull();
  });
  it('geen volledig voltooide stap (stop binnen 60 s) → geen geldig resultaat', () => {
    const { ctx } = ctxMetLease();
    const g = ftpTestModule.create(ctx);
    g.prepare({ kg: 75, ftp: 200 });
    g.start(0);
    for (let i = 0; i < 30; i++) g.update(1, frame(40));
    expect(g.stop('finished')).toBeNull();
  });
  it('W/kg en de methode staan in het resultaat', () => {
    const { g } = speel(1200, 90, { kg: 75, ftp: 200 });
    const r = g.stop('finished')!;
    expect(r.metrics.find((m) => m.name === 'W/kg')).toBeDefined();
    expect(r.metrics.some((m) => m.name.includes('ERG-RAMP'))).toBe(true);
  });
});

describe('opruimen', () => {
  it('dispose geeft de lease vrij; daarna geen trainercommando meer', () => {
    const { g, log } = speel(10, 90);
    g.dispose();
    const na = log.targets.length;
    expect(log.releases).toBe(1);
    g.dispose();                                  // herhaald aanroepen is veilig
    expect(log.releases).toBe(1);
    expect(log.targets.length).toBe(na);
  });
});

// Hulpfunctie: laatst voltooide stap op tijdstip t (zelfde regel als het model)
function laatsteStap(t: number): number {
  const n = Math.floor(t / 60);
  return n >= 1 ? 100 + 20 * (n - 1) : 0;
}
