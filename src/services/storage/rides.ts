// Ritopslag (rideHistory) en profielen. Gebruikt de bestaande IndexedDB-basis (db.ts).
// Regel voor afgebroken ritten (vastgelegd in DATA_MIGRATION/CHANGELOG):
//   - minder dan MIN_SAVED_S seconden  -> niet opslaan (per ongeluk gestart)
//   - langer, maar niet afgemaakt        -> opslaan met status 'afgebroken'
//   - afgemaakt                          -> opslaan met status 'afgemaakt'
// Opslaan is idempotent: dezelfde rit-id wordt overschreven, nooit gedupliceerd.
import type { GameResult, RideSample } from '../../types/game';
import { Repo } from './db';

export const MIN_SAVED_S = 10;

export interface RideRecord {
  readonly id: string;             // = sessie-id; dezelfde rit geeft altijd dezelfde id
  readonly profileId: string;
  readonly gameId: string;
  readonly title: string;
  readonly startedAt: number;
  readonly durationS: number;
  readonly status: 'afgemaakt' | 'afgebroken';
  readonly metrics: GameResult['metrics'];
  readonly samples: readonly RideSample[];
  readonly settings: Readonly<Record<string, string | number>>;
  /** Route waarmee gereden is (ROUTE RIJDEN). Ontbreekt bij ritten zonder route. */
  readonly routeId?: string;
}

export interface Profile {
  readonly id: string;
  readonly name: string;
  readonly kg: number;
  readonly ftp: number;
  readonly createdAt: number;
  readonly photo?: string;
  readonly rider?: string;
  readonly maxHr?: number;
  readonly restHr?: number;
}

export type SaveOutcome = { saved: true; status: RideRecord['status'] } | { saved: false; reason: 'te kort' | 'geen resultaat' };

/** Past de opslagregel toe en slaat de rit op. */
export async function saveRide(
  rides: Repo<RideRecord, string>,
  input: { sessionId: string; profileId: string; title: string; result: GameResult | null; completed: boolean; settings: Record<string, string | number>; routeId?: string | undefined },
): Promise<SaveOutcome> {
  if (!input.result) return { saved: false, reason: 'geen resultaat' };
  if (input.result.durationS < MIN_SAVED_S) return { saved: false, reason: 'te kort' };
  const status: RideRecord['status'] = input.completed ? 'afgemaakt' : 'afgebroken';
  await rides.put({
    id: input.sessionId,
    profileId: input.profileId,
    gameId: input.result.gameId,
    title: input.title,
    startedAt: input.result.startedAt,
    durationS: input.result.durationS,
    status,
    metrics: input.result.metrics,
    samples: input.result.samples ?? [],
    settings: input.settings,
    ...(input.routeId ? { routeId: input.routeId } : {}),
  });
  return { saved: true, status };
}

export async function listRides(rides: Repo<RideRecord, string>, profileId: string): Promise<RideRecord[]> {
  return (await rides.all()).filter((r) => r.profileId === profileId).sort((a, b) => b.startedAt - a.startedAt);
}

export const profileRepo = (db: IDBDatabase) => new Repo<Profile>(db, 'profiles');
export const settingsRepo = (db: IDBDatabase) => new Repo<{ key: string; value: unknown }, string>(db, 'settings');

export async function createProfile(db: IDBDatabase, input: { name: string; kg: number; ftp: number; photo?: string; rider?: string; maxHr?: number; restHr?: number }, existing?: Profile): Promise<Profile> {
  const name = input.name.trim();
  if (name.length === 0 || name.length > 30) throw new Error('Naam moet tussen 1 en 30 tekens zijn.');
  if (!(input.kg >= 30 && input.kg <= 200)) throw new Error('Gewicht moet tussen 30 en 200 kg zijn.');
  if (!(input.ftp >= 50 && input.ftp <= 600)) throw new Error('FTP moet tussen 50 en 600 W zijn.');
  if (input.maxHr !== undefined && !(input.maxHr >= 80 && input.maxHr <= 240)) throw new Error('Maximale hartslag: 80–240.');
  if (input.restHr !== undefined && !(input.restHr >= 30 && input.restHr <= 120)) throw new Error('Rusthartslag: 30–120.');
  if (input.maxHr !== undefined && input.restHr !== undefined && input.restHr >= input.maxHr) throw new Error('Rusthartslag moet lager zijn dan maximale hartslag.');
  const p: Profile = { ...input, id: existing?.id ?? ('p-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8)), name, kg: input.kg, ftp: Math.round(input.ftp), createdAt: existing?.createdAt ?? Date.now() };
  await profileRepo(db).put(p);
  return p;
}

export async function listProfiles(db: IDBDatabase): Promise<Profile[]> {
  return (await profileRepo(db).all()).sort((a, b) => a.createdAt - b.createdAt);
}

export async function setActiveProfile(db: IDBDatabase, id: string): Promise<void> {
  await settingsRepo(db).put({ key: 'activeProfile', value: id });
}

export async function getActiveProfileId(db: IDBDatabase): Promise<string | null> {
  const row = await settingsRepo(db).get('activeProfile');
  return typeof row?.value === 'string' ? row.value : null;
}

// ---- Tussentijdse opslag van een lopende of gepauzeerde rit ----
// Er is maar één concept-rit tegelijk. Die wordt bewaard zodat ritgegevens niet verloren gaan als de app
// wordt afgesloten. Een concept kan na een herstart niet worden hervat (het spel is dan weg); de gebruiker
// kan het dan opslaan als afgebroken of weggooien.

export interface RideDraft {
  readonly sessionId: string;
  readonly gameId: string;
  readonly title: string;
  readonly profileId: string;
  readonly startedAt: number;          // ms (klok van de app)
  readonly elapsedS: number;           // gereden tijd tot het opslaan
  readonly distanceKm: number;
  readonly hud: ReadonlyArray<{ readonly key: string; readonly value: number | string | null; readonly unit?: string }>;
  readonly reason: 'achtergrond' | 'trainer' | 'gebruiker' | 'lopend';
  readonly savedAt: number;
}

const DRAFT_KEY = 'rideDraft';

export async function saveDraft(db: IDBDatabase, draft: RideDraft): Promise<void> {
  await settingsRepo(db).put({ key: DRAFT_KEY, value: draft });
}

export async function loadDraft(db: IDBDatabase): Promise<RideDraft | null> {
  const row = await settingsRepo(db).get(DRAFT_KEY);
  return row && row.value && typeof row.value === 'object' ? (row.value as RideDraft) : null;
}

export async function clearDraft(db: IDBDatabase): Promise<void> {
  await settingsRepo(db).delete(DRAFT_KEY);
}

/** Zet een concept om in een resultaat, zodat het volgens dezelfde opslagregel kan worden bewaard. */
export function draftToResult(d: RideDraft): GameResult {
  return {
    gameId: d.gameId,
    startedAt: d.startedAt,
    durationS: d.elapsedS,
    metrics: [
      { name: 'duur', value: d.elapsedS, unit: 's' },
      { name: 'afstand', value: d.distanceKm, unit: 'km' },
    ],
    samples: [],          // tussentijds geen tijdreeks; alleen de totalen worden bewaard
  };
}

/** Delete a profile and its own rides/draft atomically; shared routes stay intact. */
export function deleteProfile(db: IDBDatabase, id: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['profiles', 'rideHistory', 'settings'], 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error('Profiel verwijderen mislukt.'));
    const profiles = tx.objectStore('profiles');
    const settings = tx.objectStore('settings');
    profiles.delete(id);
    const cursor = tx.objectStore('rideHistory').openCursor();
    cursor.onsuccess = () => {
      const c = cursor.result;
      if (!c) return;
      if ((c.value as RideRecord).profileId === id) c.delete();
      c.continue();
    };
    const draft = settings.get(DRAFT_KEY);
    draft.onsuccess = () => {
      if (draft.result?.value?.profileId === id) settings.delete(DRAFT_KEY);
    };
    const active = settings.get('activeProfile');
    active.onsuccess = () => {
      if (active.result?.value !== id) return;
      const remaining = profiles.getAll();
      remaining.onsuccess = () => {
        const next = (remaining.result as Profile[]).sort((a, b) => a.createdAt - b.createdAt)[0];
        if (next) settings.put({ key: 'activeProfile', value: next.id });
        else settings.delete('activeProfile');
      };
    };
  });
}
