// Opruimcontract (vastgesteld): na stop en dispose geeft een spel de trainer vrij en stuurt het geen commando's meer.
// Dit geldt voor elk spel. Free Ride en ROUTE RIJDEN worden hier allebei gecontroleerd.
import { describe, it, expect } from 'vitest';
import { freeRideModule } from '../../src/games/free-ride/game';
import { createRouteRideModule } from '../../src/services/routes/ritmodule';
import type { GameContext, GameModule, FrameInput } from '../../src/types/game';
import type { RouteDef } from '../../src/services/routes/types';

/** Nep-context dat bijhoudt wat het spel met de trainer doet. */
function volgCtx() {
  const log = { released: 0, sims: 0, afterRelease: 0, active: true };
  const lease = {
    get active() { return log.active; },
    setSimulation: () => { if (!log.active) log.afterRelease++; log.sims++; },
    setTargetPower: () => {},
    touch: () => {},
    release: () => { log.released++; log.active = false; },
  };
  const ctx = {
    gameId: 'x',
    clock: { now: () => 0 },
    device: {
      snapshot: () => ({ power: 180, cadence: 85, speed: null }),
      requestControl: () => lease,
    },
    log: () => {},
  } as unknown as GameContext;
  return { ctx, log };
}

const FRAME: FrameInput = { power: 180, cadence: 85, speed: null };
const ROUTE: RouteDef = {
  id: 'c', name: 'Contract', bron: 'gpx', fileName: null, distanceM: 1000, ascentM: 0, descentM: 0,
  ascentBron: 'gemeten', maxGradePct: 0, profile: { d: [0, 1000], e: [0, 0] }, geo: null, hoogteNotitie: null,
};

function speel(mod: GameModule, prepareParams: unknown) {
  const { ctx, log } = volgCtx();
  const g = mod.create(ctx);
  g.prepare(prepareParams);
  g.start(0);
  for (let i = 0; i < 5; i++) g.update(1, FRAME);
  g.stop('finished');
  g.dispose();
  return { g, log };
}

describe('opruimcontract: na stop en dispose', () => {
  const spellen: [string, GameModule, unknown][] = [
    ['free-ride', freeRideModule, { theme: 'kust', kg: 75, ftp: 200 }],
    ['route-ride', createRouteRideModule(ROUTE), { kg: 75, ftp: 200 }],
  ];
  for (const [naam, mod, params] of spellen) {
    it(`${naam}: trainer is vrijgegeven en er gaat geen commando meer naar de trainer`, () => {
      const { log } = speel(mod, params);
      expect(log.released).toBeGreaterThanOrEqual(1);
      expect(log.afterRelease).toBe(0);
    });

    it(`${naam}: dispose is veilig om te herhalen`, () => {
      const { g, log } = speel(mod, params);
      expect(() => g.dispose()).not.toThrow();
      expect(log.afterRelease).toBe(0);
    });
  }
});
