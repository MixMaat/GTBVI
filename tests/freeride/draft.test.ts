import { describe, it, expect } from 'vitest';
import { openDb, Repo } from '../../src/services/storage/db';
import { saveDraft, loadDraft, clearDraft, draftToResult, saveRide, type RideDraft, type RideRecord } from '../../src/services/storage/rides';

let n = 0;
const fresh = () => openDb(`draft-test-${++n}`);
const draft = (over: Partial<RideDraft> = {}): RideDraft => ({
  sessionId: 's-1', gameId: 'free-ride', title: 'Free Ride', profileId: 'p1', startedAt: 1_700_000_000_000,
  elapsedS: 125, distanceKm: 3.4, hud: [{ key: 'power', value: 210, unit: 'W' }], reason: 'achtergrond', savedAt: 1, ...over,
});

describe('concept-rit (tussentijdse opslag)', () => {
  it('een concept wordt bewaard en is daarna terug te lezen', async () => {
    const db = await fresh();
    await saveDraft(db, draft());
    const d = await loadDraft(db);
    expect(d?.elapsedS).toBe(125);
    expect(d?.reason).toBe('achtergrond');
  });

  it('het concept overleeft het sluiten en heropenen van de database (veilig bewaard)', async () => {
    const name = `draft-persist-${++n}`;
    const db1 = await openDb(name);
    await saveDraft(db1, draft({ elapsedS: 300 }));
    db1.close();
    const db2 = await openDb(name);
    expect((await loadDraft(db2))?.elapsedS).toBe(300);
    db2.close();
  });

  it('een nieuw concept vervangt het vorige (er is maar één actieve rit)', async () => {
    const db = await fresh();
    await saveDraft(db, draft({ elapsedS: 10 }));
    await saveDraft(db, draft({ elapsedS: 20 }));
    expect((await loadDraft(db))?.elapsedS).toBe(20);
  });

  it('wissen van het concept laat geen concept achter', async () => {
    const db = await fresh();
    await saveDraft(db, draft());
    await clearDraft(db);
    expect(await loadDraft(db)).toBeNull();
  });

  it('een concept opslaan als afgebroken gebruikt dezelfde opslagregel (≥ 10 s)', async () => {
    const db = await fresh();
    const rides = new Repo<RideRecord, string>(db, 'rideHistory');
    const d = draft({ elapsedS: 125 });
    const out = await saveRide(rides, { sessionId: d.sessionId, profileId: d.profileId, title: d.title, result: draftToResult(d), completed: false, settings: {} });
    expect(out).toEqual({ saved: true, status: 'afgebroken' });
    const rec = await rides.get('s-1');
    expect(rec?.durationS).toBe(125);
    expect(rec?.metrics.map((m) => m.name)).toEqual(['duur', 'afstand']);
  });

  it('een te kort concept wordt niet opgeslagen (zelfde regel)', async () => {
    const db = await fresh();
    const rides = new Repo<RideRecord, string>(db, 'rideHistory');
    const out = await saveRide(rides, { sessionId: 's-2', profileId: 'p1', title: 'x', result: draftToResult(draft({ elapsedS: 4, sessionId: 's-2' })), completed: false, settings: {} });
    expect(out).toEqual({ saved: false, reason: 'te kort' });
  });
});
