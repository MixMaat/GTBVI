// Contracttests: draaien bij elke build (npm run validate). Controleren ALLE spellen in src/games/.
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { discover, buildRegistry, validateModule } from '../../src/core/registry';
import type { GameModule, GameContext, FrameInput } from '../../src/types/game';

const GAMES_DIR = join(process.cwd(), 'src', 'games');

// Verboden in spelcode: directe toegang tot de buitenwereld. Spellen gebruiken uitsluitend src/types/ en ui/theme.
const FORBIDDEN: { pattern: RegExp; reason: string }[] = [
  { pattern: /from\s+['"][./]*core\//, reason: 'import uit core/ (gebruik de GameContext)' },
  { pattern: /from\s+['"][./]*services\//, reason: 'import uit services/ (gebruik de GameContext)' },
  { pattern: /from\s+['"][./]*games\/(?!_template)/, reason: 'import van een ander spel' },
  { pattern: /navigator\.bluetooth/, reason: 'directe Bluetooth-toegang' },
  { pattern: /\bdocument\./, reason: 'directe DOM-toegang' },
  { pattern: /\bwindow\./, reason: 'globale window-toegang' },
  { pattern: /\bfetch\s*\(/, reason: 'netwerkaanroep (gebruik de server-dienst via requires.server)' },
  { pattern: /\bWebSocket\b/, reason: 'directe websocket' },
  { pattern: /\blocalStorage\b|\bindexedDB\b/, reason: 'directe opslag (gebruik ctx.store)' },
];

function gameFiles(): { folder: string; file: string }[] {
  const out: { folder: string; file: string }[] = [];
  for (const folder of readdirSync(GAMES_DIR)) {
    const dir = join(GAMES_DIR, folder);
    if (!statSync(dir).isDirectory()) continue;
    for (const f of readdirSync(dir)) {
      if (f.endsWith('.ts') && !f.endsWith('.test.ts')) out.push({ folder, file: join(dir, f) });
    }
  }
  return out;
}

const modulesEager = import.meta.glob('../../src/games/*/game.ts', { eager: true }) as Record<string, { default: GameModule }>;

describe('contract: spelregister', () => {
  it('alle spellen (zonder _-mappen) hebben een geldige metadata en lifecycle', () => {
    const found = discover(modulesEager);
    const { issues } = buildRegistry(found);
    expect(issues).toEqual([]);
  });

  it('het sjabloon is zelf geldig (mapnaam _template uitgezonderd)', async () => {
    const tpl = (await import('../../src/games/_template/game')).default;
    expect(validateModule('template', tpl)).toEqual([]);
  });

  it('geen enkel spelbestand gebruikt verboden toegang tot de buitenwereld', () => {
    const problems: string[] = [];
    for (const { folder, file } of gameFiles()) {
      if (folder === '_template') { /* sjabloon wordt ook gecontroleerd */ }
      const src = readFileSync(file, 'utf8');
      for (const rule of FORBIDDEN) {
        if (rule.pattern.test(src)) problems.push(`${folder}/${file.split(/[\\/]/).pop()}: ${rule.reason}`);
      }
    }
    expect(problems).toEqual([]);
  });
});

describe('contract: lifecycle van elk spel (met een simulator-context)', () => {
  const found = discover(modulesEager);
  const withTemplate = [
    ...found,
    { folder: '_template', module: (modulesEager['../../src/games/_template/game.ts']?.default) ?? null as unknown as GameModule },
  ].filter((d) => d.module);

  for (const { folder, module } of withTemplate) {
    it(`${folder}: prepare → start → update → pause → resume → stop → dispose, en dispose is idempotent`, () => {
      let now = 0;
      const frame: FrameInput = { power: 150, cadence: 80, speed: 25 };
      const ctx: GameContext = {
        gameId: module.meta.id,
        clock: { now: () => now },
        device: { snapshot: () => frame, requestControl: () => null },
        log: () => {},
      };
      const inst = module.create(ctx);
      inst.prepare({});
      inst.start(0);
      for (let i = 0; i < 5; i++) { now += 100; inst.update(0.1, frame); }
      inst.pause();
      inst.resume();
      inst.update(0.1, frame);
      const hud = inst.hud();
      expect(Array.isArray(hud.fields)).toBe(true);
      expect(() => inst.render({ text() {}, circle() {}, rect() {} })).not.toThrow();
      const result = inst.stop('user');
      expect(result === null || (typeof result.gameId === 'string' && Array.isArray(result.metrics))).toBe(true);
      inst.dispose();
      expect(() => inst.dispose()).not.toThrow();
    });
  }
});
