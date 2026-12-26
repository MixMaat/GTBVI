// Registry-allowlist: alleen de spellen die in het huidige hoofdmenu beschikbaar zijn.
import { describe, it, expect } from 'vitest';
import { filterZichtbaar, ZICHTBARE_SPELLEN } from '../../src/games/zichtbaar';
import { discover, buildRegistry } from '../../src/core/registry';
import ftpTest from '../../src/games/ftp-test/game';
import sprint8 from '../../src/games/sprint8/game';
import speed from '../../src/games/speed/game';
import achtervolging from '../../src/games/achtervolging/game';
import vluchten from '../../src/games/vluchten/game';
import type { GameModule } from '../../src/types/game';

const alle = (ids: string[]) => Object.fromEntries(ids.map((id) => [`./games/${id}/game.ts`, { default: { meta: {} } as unknown as GameModule }]));

describe('allowlist', () => {
  it('staat FTP-test, Sprint 8 en Vluchten toe', () => {
    expect([...ZICHTBARE_SPELLEN].sort()).toEqual(['achtervolging', 'ftp-test', 'speed', 'sprint8', 'vluchten']);
  });
  it('filtert Free Ride en _template eruit', () => {
    const uit = filterZichtbaar(alle(['free-ride', 'ftp-test', 'sprint8', 'vluchten', '_template']));
    expect(Object.keys(uit).sort()).toEqual(['./games/ftp-test/game.ts', './games/sprint8/game.ts', './games/vluchten/game.ts']);
  });
  it('onbekende mappen en bestanden die geen game.ts zijn worden niet geladen', () => {
    const uit = filterZichtbaar({ './games/ftp-test/model.ts': {}, './games/nieuw/game.ts': {}, './games/ftp-test/game.ts': {} });
    expect(Object.keys(uit)).toEqual(['./games/ftp-test/game.ts']);
  });
});

describe('registry met de allowlist', () => {
  it('registreert precies de vijf zichtbare spellen zonder validatiefouten of dubbelen', () => {
    const modules = {
      './games/free-ride/game.ts': { default: { meta: {} } as unknown as GameModule },
      './games/ftp-test/game.ts': { default: ftpTest },
      './games/sprint8/game.ts': { default: sprint8 },
      './games/vluchten/game.ts': { default: vluchten },
      './games/speed/game.ts': { default: speed },
      './games/achtervolging/game.ts': { default: achtervolging },
    };
    const { games, issues } = buildRegistry(discover(filterZichtbaar(modules)));
    expect(games.map((g) => g.meta.id).sort()).toEqual(['achtervolging', 'ftp-test', 'speed', 'sprint8', 'vluchten']);
    expect(issues).toEqual([]);
  });
  it('FTP-test verschijnt precies één keer', () => {
    const modules = { './games/ftp-test/game.ts': { default: ftpTest } };
    const { games } = buildRegistry(discover(filterZichtbaar(modules)));
    expect(games.filter((g) => g.meta.id === 'ftp-test').length).toBe(1);
  });
});
