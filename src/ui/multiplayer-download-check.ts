import { askWorker, formatBytes } from '../services/downloads/manager';
import type { GameId, Room } from '../services/multiplayer/lobby';
import { assertRelease, checkedManifest, matchFiles, missingMatchFiles, UPDATE_REQUIRED, type MatchFilesRequest } from '../services/multiplayer/match-downloads';
import { riderId, riderSheet, sprintRivalRiderId } from './rider-choice';
import { sceneryPreference } from './scenery-627';

function selection(game: GameId, room: Room, appearance?: string): MatchFilesRequest {
  const riders = room.players.map(p => riderSheet(riderId(p.rider)));
  riders.push(riderSheet(riderId(appearance)));
  if (game === 'sprint8') riders.push(...room.players.map(p => riderSheet(sprintRivalRiderId(p.rider))));
  if (game === 'vluchten') riders.push(riderSheet('fugitive'));
  const environment = game === 'sprint8' || game === 'vluchten' ? sceneryPreference(game) : undefined;
  return {game, ...(environment ? {environment} : {}), riderUrls: [...new Set(riders)].sort()};
}
export function matchDownloadSelection(game: GameId, room: Room, appearance?: string): string {
  return JSON.stringify(selection(game, room, appearance));
}

// Called only in the online lobby, before ready/start. No timers in a race,
// no cache deletion, no forced reload or service-worker activation.
export async function checkMultiplayerDownloads(options: {
  game: GameId; room?: Room; appearance?: string; signal: AbortSignal; notify: (text: string) => void;
}): Promise<{build: string; selection?: string}> {
  const { signal, notify } = options;
  signal.throwIfAborted();
  const controller = navigator.serviceWorker?.controller;
  if (!controller) throw Error('Downloadbeheer is nog niet actief. Sluit GTBVI en open het opnieuw.');
  const base = new URL(import.meta.env.BASE_URL, location.href);
  const entry = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src ?? '';
  const current = async () => checkedManifest(await askWorker(controller, {type: 'GTBVI_STATUS'}));
  const published = async () => {
    const url = new URL('download-manifest.json', base);
    url.searchParams.set('mp05', String(Date.now())); // existing worker leaves unknown URLs network-only
    const r = await fetch(url, {cache: 'no-store', credentials: 'same-origin', signal: AbortSignal.any([signal, AbortSignal.timeout(10000)])});
    if (!r.ok) throw Error('Actuele GTBVI-versie niet beschikbaar. Probeer opnieuw.');
    return checkedManifest(await r.json());
  };
  const local = await current();
  const remote = await published();
  const stillControlled = () => {
    signal.throwIfAborted();
    if (navigator.serviceWorker.controller !== controller) throw Error(UPDATE_REQUIRED);
  };
  stillControlled();
  assertRelease(local, remote, base, entry);
  if (options.room) {
    const request = selection(options.game, options.room, options.appearance);
    const selectionKey = JSON.stringify(request);
    const files = matchFiles(local, base, request);
    const missing = missingMatchFiles(local, files);
    const bytes = missing.reduce((n,f) => n + f.bytes, 0);
    for (let i=0; i<missing.length; i++) {
      stillControlled();
      notify(`Benodigde spelbestanden: ${i+1}/${missing.length} (${formatBytes(bytes)} totaal).`);
      // Exact manifest URL: the existing worker verifies SHA-256 and stores it.
      // No second cache or full optional module download is created here.
      const response = await fetch(new URL(missing[i]!.url, base), {credentials: 'same-origin', signal: AbortSignal.any([signal, AbortSignal.timeout(120000)])});
      if (!response.ok) throw Error(`Spelbestand niet beschikbaar: ${missing[i]!.path}`);
      if (response.body) {
        const reader = response.body.getReader();
        try { while (!(await reader.read()).done) signal.throwIfAborted(); } finally { reader.releaseLock(); }
      }
    }
    const after = await current();
    stillControlled();
    assertRelease(after, missing.length ? await published() : remote, base, entry);
    stillControlled();
    if (missingMatchFiles(after, files).length) throw Error('Niet alle benodigde spelbestanden zijn lokaal opgeslagen. Controleer de opslagruimte en probeer opnieuw.');
    if (matchDownloadSelection(options.game, options.room, options.appearance) !== selectionKey) throw Error('De gekozen spelbestanden zijn gewijzigd. Meld je opnieuw gereed.');
    return {build: local.build, selection: selectionKey};
  }
  return {build: local.build};
}
