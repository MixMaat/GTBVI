// Spelregister. Ontdekt spellen automatisch via de mapstructuur (src/games/<id>/game.ts).
// Een nieuwe map wordt vanzelf opgepikt; de registry zelf hoeft niet te veranderen.
import type { GameModule } from '../types/game';

export interface DiscoveredModule {
  readonly folder: string;   // mapnaam, bv. 'vluchten'
  readonly module: GameModule;
}

export interface ValidationIssue {
  readonly gameFolder: string;
  readonly message: string;
}

const ID_RE = /^[a-z][a-z0-9-]*$/;
const EVENT_RE = /^[a-z0-9]+:[a-zA-Z0-9]+$/;
const CATEGORIES = ['training', 'online', 'instelling'] as const;
const KINDS = ['offline', 'online', 'both'] as const;
const CONTROL = ['erg', 'sim'] as const;
const ALLOWED_REQUIRES = ['control', 'multiplayer', 'server', 'audio'] as const;
const CHAT_PRESET_COUNT = 6;

/** Valideert één module. Retourneert alle problemen (leeg = geldig). */
export function validateModule(folder: string, mod: unknown): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const err = (message: string) => issues.push({ gameFolder: folder, message });
  const m = mod as Partial<GameModule> | undefined;
  if (!m || typeof m !== 'object' || !m.meta || typeof m.create !== 'function') {
    err('module moet een default export zijn met "meta" en "create()"');
    return issues;
  }
  const meta = m.meta;
  if (typeof meta.id !== 'string' || !ID_RE.test(meta.id)) err(`id "${String(meta.id)}" is ongeldig (kebab-case, a-z, 0-9, -)`);
  else if (meta.id !== folder) err(`id "${meta.id}" moet gelijk zijn aan de mapnaam "${folder}"`);
  for (const k of ['title', 'icon', 'description'] as const) {
    if (typeof meta[k] !== 'string' || meta[k].trim() === '') err(`"${k}" ontbreekt of is leeg`);
  }
  if (!(CATEGORIES as readonly string[]).includes(meta.category)) err(`category "${String(meta.category)}" is ongeldig`);
  if (!(KINDS as readonly string[]).includes(meta.kind)) err(`kind "${String(meta.kind)}" is ongeldig`);
  if (typeof meta.order !== 'number' || !Number.isFinite(meta.order)) err('"order" moet een getal zijn');

  const req = (meta.requires ?? {}) as Record<string, unknown>;
  for (const key of Object.keys(req)) {
    if (!(ALLOWED_REQUIRES as readonly string[]).includes(key)) err(`requires."${key}" is niet toegestaan`);
  }
  if (req.control !== undefined && !(CONTROL as readonly string[]).includes(req.control as string)) {
    err(`requires.control "${String(req.control)}" is ongeldig`);
  }
  // Offline spellen mogen NIET afhankelijk zijn van multiplayer of de server.
  if (meta.kind === 'offline' && (req.multiplayer !== undefined || req.server !== undefined)) {
    err('een offline spel mag geen requires.multiplayer of requires.server hebben');
  }
  const mp = req.multiplayer as { events?: unknown; chatPresets?: unknown; minPlayers?: unknown } | undefined;
  if (mp) {
    if (!Array.isArray(mp.events) || mp.events.some((e) => typeof e !== 'string' || !EVENT_RE.test(e))) {
      err('requires.multiplayer.events: elk event moet "spel:naam" zijn');
    }
    if (!Array.isArray(mp.chatPresets) || mp.chatPresets.length !== CHAT_PRESET_COUNT) {
      err(`requires.multiplayer.chatPresets moet precies ${CHAT_PRESET_COUNT} reacties hebben`);
    }
    if (mp.minPlayers !== 1 && mp.minPlayers !== 2) err('requires.multiplayer.minPlayers moet 1 of 2 zijn');
  }
  const srv = req.server as { actions?: unknown } | undefined;
  if (srv && (!Array.isArray(srv.actions) || srv.actions.some((a) => typeof a !== 'string'))) {
    err('requires.server.actions moet een lijst van namen zijn');
  }
  const schema = meta.settings?.schema ?? [];
  const keys = new Set<string>();
  for (const f of schema) {
    if (keys.has(f.key)) err(`instelling "${f.key}" komt dubbel voor`);
    keys.add(f.key);
    if (f.type === 'number') {
      if (!(f.min < f.max)) err(`instelling "${f.key}": min moet kleiner zijn dan max`);
      if (f.default < f.min || f.default > f.max) err(`instelling "${f.key}": standaardwaarde valt buiten het bereik`);
    } else if (f.type === 'choice') {
      if (!f.options.includes(f.default)) err(`instelling "${f.key}": standaardwaarde is geen geldige keuze`);
    } else {
      err(`instelling "${String((f as { key?: unknown }).key)}": onbekend type`);
    }
  }
  return issues;
}

/** Valideert een hele verzameling, inclusief unieke id's. */
export function validateAll(found: readonly DiscoveredModule[]): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  for (const d of found) issues.push(...validateModule(d.folder, d.module));
  // Dubbele id's: BEIDE mappen worden geweigerd, want het is onduidelijk welke de juiste is.
  const byId = new Map<string, string[]>();
  for (const d of found) {
    const id = d.module.meta?.id;
    if (typeof id !== 'string') continue;
    byId.set(id, [...(byId.get(id) ?? []), d.folder]);
  }
  for (const [id, folders] of byId) {
    if (folders.length < 2) continue;
    for (const f of folders) {
      issues.push({ gameFolder: f, message: `id "${id}" wordt door meerdere mappen gebruikt (${folders.join(', ')})` });
    }
  }
  return issues;
}

/** Zet ontdekte modules om in het menu: alleen geldige, gesorteerd op order. Ongeldige worden NIET geladen. */
export function buildRegistry(found: readonly DiscoveredModule[]): { games: GameModule[]; issues: ValidationIssue[] } {
  const issues = validateAll(found);
  const bad = new Set(issues.map((i) => i.gameFolder));
  const games = found
    .filter((d) => !bad.has(d.folder))
    .map((d) => d.module)
    .sort((a, b) => a.meta.order - b.meta.order || a.meta.id.localeCompare(b.meta.id));
  return { games, issues };
}

/** Haalt de mapnaam uit een glob-pad zoals "./../games/vluchten/game.ts". Mappen met "_" worden genegeerd. */
export function folderFromPath(path: string): string | null {
  const m = /games\/([^/]+)\/game\.(ts|js)$/.exec(path);
  if (!m) return null;
  const folder = m[1]!;
  return folder.startsWith('_') ? null : folder;
}

/** Ontdekt modules uit een import.meta.glob-resultaat (eager). Sjabloonmappen (_) worden overgeslagen. */
export function discover(modules: Record<string, { default: GameModule }>): DiscoveredModule[] {
  const out: DiscoveredModule[] = [];
  for (const [path, mod] of Object.entries(modules)) {
    const folder = folderFromPath(path);
    if (folder === null) continue;
    out.push({ folder, module: mod.default });
  }
  return out;
}
