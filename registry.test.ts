import { describe, it, expect } from 'vitest';
import { validateModule, validateAll, buildRegistry, folderFromPath, discover } from '../../src/core/registry';
import template from '../../src/games/_template/game';
import type { GameModule } from '../../src/types/game';

const base = (over: Partial<GameModule['meta']> = {}): GameModule => ({
  meta: {
    id: 'voorbeeld', title: 'Voorbeeld', icon: './i.png', description: 'd', category: 'training', order: 1, kind: 'offline', requires: {},
    ...over,
  },
  create: () => { throw new Error('niet gebruikt'); },
});

describe('validateModule', () => {
  it('het sjabloon is geldig (met de mapnaam _template uitgezonderd, want dat is een sjabloon)', () => {
    const issues = validateModule('voorbeeld', { ...template, meta: { ...template.meta, id: 'voorbeeld' } });
    expect(issues).toEqual([]);
  });

  it('weigert een id die niet gelijk is aan de mapnaam', () => {
    const issues = validateModule('andere-map', base());
    expect(issues.some((i) => i.message.includes('moet gelijk zijn aan de mapnaam'))).toBe(true);
  });

  it('weigert ongeldige id-tekens (hoofdletters, spaties)', () => {
    expect(validateModule('Free Ride', base({ id: 'Free Ride' })).some((i) => i.message.includes('ongeldig'))).toBe(true);
  });

  it('weigert lege titel of beschrijving', () => {
    const issues = validateModule('voorbeeld', base({ title: '  ', description: '' }));
    expect(issues.map((i) => i.message).join(' ')).toMatch(/title.*leeg|description.*leeg/);
  });

  it('weigert een onbekende category en kind', () => {
    const issues = validateModule('voorbeeld', base({ category: 'arcade' as never, kind: 'lan' as never }));
    expect(issues.length).toBeGreaterThanOrEqual(2);
  });

  it('weigert een onbekende requires-sleutel (bv. direct bluetooth-toegang)', () => {
    const issues = validateModule('voorbeeld', base({ requires: { bluetooth: true } as never }));
    expect(issues.some((i) => i.message.includes('niet toegestaan'))).toBe(true);
  });

  it('een offline spel mag geen multiplayer of server hebben', () => {
    const issues = validateModule('voorbeeld', base({
      kind: 'offline',
      requires: { multiplayer: { events: ['voorbeeld:start'], chatPresets: Array(6).fill({ emoji: 'x', text: 'x', side: 'l', label: 'x' }), minPlayers: 2 } },
    }));
    expect(issues.some((i) => i.message.includes('offline spel mag geen'))).toBe(true);
  });

  it('multiplayer vereist precies zes chatreacties en geldige eventnamen', () => {
    const issues = validateModule('voorbeeld', base({
      kind: 'both',
      requires: { multiplayer: { events: ['geen-dubbele-punt'], chatPresets: [], minPlayers: 2 } },
    }));
    expect(issues.some((i) => i.message.includes('chatPresets'))).toBe(true);
    expect(issues.some((i) => i.message.includes('spel:naam'))).toBe(true);
  });

  it('instellingen: min < max en default binnen het bereik', () => {
    const issues = validateModule('voorbeeld', base({
      settings: { schema: [{ key: 'a', label: 'a', type: 'number', min: 10, max: 5, default: 7 }] },
    }));
    expect(issues.some((i) => i.message.includes('min moet kleiner'))).toBe(true);
  });

  it('instellingen: choice-default moet een geldige optie zijn', () => {
    const issues = validateModule('voorbeeld', base({
      settings: { schema: [{ key: 'p', label: 'p', type: 'choice', options: ['a', 'b'], default: 'c' }] },
    }));
    expect(issues.some((i) => i.message.includes('geen geldige keuze'))).toBe(true);
  });

  it('weigert een module zonder create()', () => {
    expect(validateModule('voorbeeld', { meta: base().meta })[0]?.message).toContain('create');
  });
});

describe('validateAll en buildRegistry', () => {
  it('weigert dubbele id\'s, en laadt geen van de twee', () => {
    const found = [
      { folder: 'a', module: { ...base({ id: 'a' }) } },
      { folder: 'a2', module: { ...base({ id: 'a' }) } },
      { folder: 'b', module: base({ id: 'b' }) },
    ];
    const issues = validateAll(found);
    expect(issues.filter((i) => i.message.includes('meerdere mappen')).map((i) => i.gameFolder).sort()).toEqual(['a', 'a2']);
    const { games } = buildRegistry(found);
    expect(games.map((g) => g.meta.id)).toEqual(['b']);
  });

  it('sorteert op order en laadt alleen geldige spellen', () => {
    const found = [
      { folder: 'c', module: base({ id: 'c', order: 30 }) },
      { folder: 'a', module: base({ id: 'a', order: 10 }) },
      { folder: 'kapot', module: base({ id: 'kapot', title: '' }) },
    ];
    const { games, issues } = buildRegistry(found);
    expect(games.map((g) => g.meta.id)).toEqual(['a', 'c']);
    expect(issues.some((i) => i.gameFolder === 'kapot')).toBe(true);
  });
});

describe('automatische ontdekking', () => {
  it('mappen die met _ beginnen worden overgeslagen', () => {
    expect(folderFromPath('../games/_template/game.ts')).toBeNull();
    expect(folderFromPath('../games/vluchten/game.ts')).toBe('vluchten');
    expect(folderFromPath('../games/vluchten/readme.md')).toBeNull();
  });

  it('discover leest het glob-resultaat (zonder de registry aan te passen)', () => {
    const fake = {
      '../games/_template/game.ts': { default: template },
      '../games/voorbeeld/game.ts': { default: base() },
    };
    const found = discover(fake);
    expect(found.map((f) => f.folder)).toEqual(['voorbeeld']);
  });
});
