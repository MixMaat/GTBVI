// Registry-allowlist (fase 2A): precies de bedoelde spellen zichtbaar, geen dubbelen, geen onbekende modules.
import { describe, it, expect } from 'vitest';
import { filterZichtbaar, ZICHTBARE_SPELLEN } from '../../src/games/zichtbaar';
import { discover, buildRegistry } from '../../src/core/registry';
import freeRide from '../../src/games/free-ride/game';
import ftpTest from '../../src/games/ftp-test/game';
import sprint8 from '../../src/games/sprint8/game';
import type { GameModule } from '../../src/types/game';

const alle = (ids: string[]) => Object.fromEntries(ids.map((id) => [`./games/${id}/game.ts`, { default: { meta: {} } as unknown as GameModule }]));

describe('allowlist', () => {
  it('staat exact free-ride en ftp-test toe', () => {
    expect([...ZICHTBARE_SPELLEN].sort()).toEqual(['free-ride', 'ftp-test', 'sprint8']);
  });
  it('filtert vluchten en _template eruit (sprint8 is zichtbaar)', () => {
    const uit = filterZichtbaar(alle(['free-ride', 'ftp-test', 'sprint8', 'vluchten', '_template']));
    expect(Object.keys(uit).sort()).toEqual(['./games/free-ride/game.ts', './games/ftp-test/game.ts', './games/sprint8/game.ts']);
  });
  it('onbekende mappen en bestanden die geen game.ts zijn worden niet geladen', () => {
    const uit = filterZichtbaar({ './games/ftp-test/model.ts': {}, './games/nieuw/game.ts': {}, './games/ftp-test/game.ts': {} });
    expect(Object.keys(uit)).toEqual(['./games/ftp-test/game.ts']);
  });
});

describe('registry met de allowlist', () => {
  it('precies de drie toegestane spellen, zonder validatiefouten, zonder dubbelen', () => {
    const modules = { './games/free-ride/game.ts': { default: freeRide }, './games/ftp-test/game.ts': { default: ftpTest }, './games/sprint8/game.ts': { default: sprint8 }, './games/vluchten/game.ts': { default: { meta: { id: 'vluchten' } } as unknown as GameModule } };
    const { games, issues } = buildRegistry(discover(filterZichtbaar(modules)));
    expect(games.map((g) => g.meta.id).sort()).toEqual(['free-ride', 'ftp-test', 'sprint8']);
    expect(issues).toEqual([]);
  });
  it('FTP-test verschijnt precies één keer', () => {
    const modules = { './games/ftp-test/game.ts': { default: ftpTest } };
    const { games } = buildRegistry(discover(filterZichtbaar(modules)));
    expect(games.filter((g) => g.meta.id === 'ftp-test').length).toBe(1);
  });
});
