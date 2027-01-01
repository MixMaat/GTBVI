import type { DownloadFile, DownloadManifest } from '../downloads/manager';

// The existing service worker owns the verified cache. This module only selects
// files required by a particular lobby and compares its release identifiers.
export type MatchDownloadGame = 'sprint8' | 'vluchten' | 'vault-coop' | 'vault-versus';
export const UPDATE_REQUIRED = 'Er is een andere GTBVI-build beschikbaar. Sluit alle GTBVI-vensters en open het spel opnieuw; probeer daarna opnieuw.';
export const validBuild = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{32}$/.test(value);

export function checkedManifest(value: unknown): DownloadManifest {
  const invalid = () => Error('Ongeldig downloadmanifest. Open GTBVI opnieuw.');
  if (!value || typeof value !== 'object') throw invalid();
  const m = value as DownloadManifest;
  if (m.schema !== 1 || !validBuild(m.build) || typeof m.appVersion !== 'string' || !Array.isArray(m.modules)) throw invalid();
  const ids = new Set<string>(), paths = new Set<string>();
  for (const mod of m.modules) {
    if (!mod || typeof mod.id !== 'string' || ids.has(mod.id) || !Array.isArray(mod.files) || !Array.isArray(mod.dependencies) || !mod.dependencies.every(d => typeof d === 'string') || (mod.localPaths !== undefined && (!Array.isArray(mod.localPaths) || !mod.localPaths.every(p => typeof p === 'string')))) throw invalid();
    ids.add(mod.id);
    for (const f of mod.files) {
      if (!f || typeof f.path !== 'string' || paths.has(f.path) || !f.path || f.path.split('/').some(p => !p || p === '.' || p === '..') || f.path.includes('\\') || f.url !== f.path.split('/').map(encodeURIComponent).join('/') || !Number.isSafeInteger(f.bytes) || f.bytes < 0 || !/^[0-9a-f]{64}$/.test(f.sha256)) throw invalid();
      paths.add(f.path);
    }
  }
  if (!ids.has('core')) throw invalid();
  return m;
}

export function assertRelease(local: DownloadManifest, published: DownloadManifest, base: URL, entry: string): void {
  if (local.build !== published.build || local.appVersion !== published.appVersion) throw Error(UPDATE_REQUIRED);
  const core = local.modules.find(m => m.id === 'core');
  if (!entry || !core?.files.some(f => /\.m?js$/i.test(f.path) && new URL(f.url, base).href === entry)) throw Error(UPDATE_REQUIRED);
}

export interface MatchFilesRequest { game: MatchDownloadGame; environment?: string; riderUrls: readonly string[] }
export function matchFiles(manifest: DownloadManifest, base: URL, request: MatchFilesRequest): DownloadFile[] {
  const selected = new Map<string, DownloadFile>();
  const seen = new Set<string>();
  const modules = new Map(manifest.modules.map(m => [m.id, m]));
  const all = manifest.modules.flatMap(m => m.files);
  function include(id: string): void {
    if (seen.has(id)) return;
    seen.add(id);
    // The existing environment/vault dependency on sprites is intentionally
    // satisfied here by the actual riders and game-specific sprites below.
    if (id === 'sprites' && !modules.get(id)?.required) return;
    const m = modules.get(id);
    if (!m) throw Error(`Benodigde downloadmodule ontbreekt: ${id}`);
    for (const dep of m.dependencies) {
      // De Kuip only reuses the three Feyenoord crowd strips, not the city.
      if (id === 'environment:de-kuip' && dep === 'environment:rotterdam') continue;
      include(dep);
    }
    for (const f of m.files) selected.set(f.path, f);
  }
  include('core');
  for (const m of manifest.modules) if (m.required) include(m.id);
  if (modules.has('effects')) include('effects');
  if (request.game === 'vault-coop' || request.game === 'vault-versus') include('vault');
  else {
    if (!request.environment) throw Error('Geen speelomgeving gekozen.');
    include('scenery');
    include(`environment:${request.environment}`);
    // Current stadium renderers reuse specific city skies/crowds. Select the
    // exact named assets across module boundaries, including Vite-hashed files.
    const shared: Record<string, readonly string[]> = {
      'philips-stadion': ['eindhoven-sky', ...[1,2,3].map(n => `eindhoven-psv-crowd-0${n}`)],
      'az-stadion': [1,2,3].map(n => `alkmaar-az-crowd-0${n}`),
      'de-kuip': [1,2,3].map(n => `rotterdam-feyenoord-crowd-0${n}`),
      'colosseum': [1,2,3].map(n => `italy-roman-crowd-0${n}`),
      'roubaix': [1,2,3].map(n => `france-cycling-crowd-0${n}`),
    };
    for (const stem of shared[request.environment] ?? []) {
      const re = new RegExp(`^${stem}(?:-[A-Za-z0-9_-]{8})?\\.webp$`);
      const files = all.filter(f => re.test(f.path.split('/').at(-1) ?? ''));
      if (!files.length) throw Error(`Benodigd stadionbestand ontbreekt: ${stem}`);
      for (const f of files) selected.set(f.path, f);
    }
  }
  // Match exact Vite asset URLs, not a guessed hash or a whole sprites pack.
  for (const url of new Set(request.riderUrls)) {
    const f = all.find(file => new URL(file.url, base).href === url);
    if (!f) throw Error('Een benodigde fietser ontbreekt in deze GTBVI-build.');
    selected.set(f.path, f);
  }
  if (request.game === 'vluchten') {
    for (const f of all) if (/^(civilian-|police-|powerup-|escape-shop-|cyclist-(?:police|fugitive)(?:-|\.))/i.test(f.path.split('/').at(-1) ?? '')) selected.set(f.path, f);
  }
  return [...selected.values()];
}

export function missingMatchFiles(manifest: DownloadManifest, files: readonly DownloadFile[]): DownloadFile[] {
  // installed is dependency-wide; localPaths is the authoritative per-file cache inventory.
  const paths = new Set(manifest.modules.flatMap(m => m.localPaths ?? []));
  return files.filter(f => !paths.has(f.path));
}

export function peerIds(players: readonly {id: string}[]): string[] { return players.map(p => p.id).sort(); }
export interface PreparedMatch { code: string; build: string; peers: readonly string[] }
export function preparedFor(prepared: PreparedMatch | undefined, room: {code: string; players: readonly {id: string; clientBuild?: string | null}[]}): boolean {
  return !!prepared && validBuild(prepared.build) && prepared.code === room.code && room.players.length >= 2 &&
    JSON.stringify(prepared.peers) === JSON.stringify(peerIds(room.players)) && room.players.every(p => p.clientBuild === prepared.build);
}
