import { describe, it, expect } from 'vitest';
import { openDb, Repo } from '../../src/services/storage/db';
import { saveRide, listRides, MIN_SAVED_S, type RideRecord, createProfile, deleteProfile, listProfiles, setActiveProfile, getActiveProfileId } from '../../src/services/storage/rides';
import { buildTcx } from '../../src/services/share/tcx';
import type { GameResult } from '../../src/types/game';

let n = 0;
const fresh = () => openDb(`ride-test-${++n}`);
const result = (durationS: number, over: Partial<GameResult> = {}): GameResult => ({
  gameId: 'free-ride', startedAt: 1_700_000_000_000, durationS, metrics: [{ name: 'afstand', value: 5, unit: 'km' }],
  samples: [{ t: 0, power: 200, cadence: 90, speedKmh: 25, heartRate: null, gradePct: 0, distanceM: 0 }], ...over,
});

describe('ritopslag – vaste regel', () => {
  it('een afgemaakte rit wordt opgeslagen met status afgemaakt', async () => {
    const db = await fresh(); const rides = new Repo<RideRecord, string>(db, 'rideHistory');
    const out = await saveRide(rides, { sessionId: 's1', profileId: 'p1', title: 'Free Ride', result: result(120), completed: true, settings: { theme: 'kust' } });
    expect(out).toEqual({ saved: true, status: 'afgemaakt' });
    expect((await rides.get('s1'))?.status).toBe('afgemaakt');
  });

  it('een afgebroken rit (langer dan 10 s) wordt opgeslagen met status afgebroken', async () => {
    const db = await fresh(); const rides = new Repo<RideRecord, string>(db, 'rideHistory');
    const out = await saveRide(rides, { sessionId: 's2', profileId: 'p1', title: 'Free Ride', result: result(60), completed: false, settings: {} });
    expect(out).toEqual({ saved: true, status: 'afgebroken' });
  });

  it('een te korte rit (< 10 s) wordt niet opgeslagen', async () => {
    const db = await fresh(); const rides = new Repo<RideRecord, string>(db, 'rideHistory');
    const out = await saveRide(rides, { sessionId: 's3', profileId: 'p1', title: 'x', result: result(MIN_SAVED_S - 1), completed: false, settings: {} });
    expect(out).toEqual({ saved: false, reason: 'te kort' });
    expect(await rides.count()).toBe(0);
  });

  it('zonder resultaat wordt niets opgeslagen', async () => {
    const db = await fresh(); const rides = new Repo<RideRecord, string>(db, 'rideHistory');
    expect(await saveRide(rides, { sessionId: 's4', profileId: 'p1', title: 'x', result: null, completed: true, settings: {} }))
      .toEqual({ saved: false, reason: 'geen resultaat' });
  });

  it('dezelfde rit twee keer opslaan geeft geen duplicaat', async () => {
    const db = await fresh(); const rides = new Repo<RideRecord, string>(db, 'rideHistory');
    await saveRide(rides, { sessionId: 'dup', profileId: 'p1', title: 'x', result: result(60), completed: true, settings: {} });
    await saveRide(rides, { sessionId: 'dup', profileId: 'p1', title: 'x', result: result(60), completed: true, settings: {} });
    expect(await rides.count()).toBe(1);
  });

  it('een opgeslagen rit blijft beschikbaar na een nieuwe verbinding (herladen)', async () => {
    const name = `ride-persist-${++n}`;
    const db1 = await openDb(name);
    await saveRide(new Repo<RideRecord, string>(db1, 'rideHistory'), { sessionId: 'keep', profileId: 'p1', title: 'Free Ride', result: result(90), completed: true, settings: { theme: 'berg' } });
    db1.close();
    const db2 = await openDb(name);
    const rec = await new Repo<RideRecord, string>(db2, 'rideHistory').get('keep');
    expect(rec?.settings).toEqual({ theme: 'berg' });
    expect(rec?.samples.length).toBe(1);
    db2.close();
  });

  it('ritten zijn per profiel gescheiden en nieuwste eerst', async () => {
    const db = await fresh(); const rides = new Repo<RideRecord, string>(db, 'rideHistory');
    await saveRide(rides, { sessionId: 'a', profileId: 'p1', title: 'x', result: { ...result(60), startedAt: 1 }, completed: true, settings: {} });
    await saveRide(rides, { sessionId: 'b', profileId: 'p1', title: 'x', result: { ...result(60), startedAt: 2 }, completed: true, settings: {} });
    await saveRide(rides, { sessionId: 'c', profileId: 'p2', title: 'x', result: { ...result(60), startedAt: 3 }, completed: true, settings: {} });
    expect((await listRides(rides, 'p1')).map((r) => r.id)).toEqual(['b', 'a']);
  });
});

describe('profielen', () => {
  it('nieuw profiel aanmaken en weer ophalen', async () => {
    const db = await fresh();
    const p = await createProfile(db, { name: '  Anna ', kg: 65, ftp: 210 });
    expect(p.name).toBe('Anna');
    expect((await listProfiles(db)).map((x) => x.id)).toEqual([p.id]);
  });

  it('ongeldige invoer wordt geweigerd', async () => {
    const db = await fresh();
    await expect(createProfile(db, { name: '  ', kg: 70, ftp: 200 })).rejects.toThrow(/Naam/);
    await expect(createProfile(db, { name: 'x', kg: 10, ftp: 200 })).rejects.toThrow(/Gewicht/);
    await expect(createProfile(db, { name: 'x', kg: 70, ftp: 9999 })).rejects.toThrow(/FTP/);
  });

  it('actief profiel onthouden', async () => {
    const db = await fresh();
    const p = await createProfile(db, { name: 'Bas', kg: 80, ftp: 250 });
    await setActiveProfile(db, p.id);
    expect(await getActiveProfileId(db)).toBe(p.id);
  });
});

describe('TCX-export (delen)', () => {
  it('bevat tijdstempels, afstand, vermogen en de notitie', () => {
    const xml = buildTcx({ name: 'Free Ride <test>', startedAt: 0, samples: [
      { t: 0, power: 200, cadence: 90, speedKmh: 20, heartRate: 140, gradePct: 0, distanceM: 0 },
      { t: 1000, power: 210, cadence: 91, speedKmh: 36, heartRate: null, gradePct: 0, distanceM: 10 },
    ] });
    expect(xml).toContain('<Watts>200</Watts>');
    expect(xml).toContain('<HeartRateBpm><Value>140</Value></HeartRateBpm>');
    expect(xml).toContain('<DistanceMeters>10.0</DistanceMeters>');
    expect(xml).toContain('Free Ride &lt;test&gt;');   // geëscaped
  });
});

it('editing a profile preserves its identity and existing rides', async () => {
  const db = await fresh();
  const p = await createProfile(db, {name:'A',kg:75,ftp:200});
  const rides = new Repo<RideRecord,string>(db,'rideHistory');
  await saveRide(rides,{sessionId:'old',profileId:p.id,title:'Ride',result:result(60),completed:true,settings:{}});
  const edited = await createProfile(db,{name:'B',kg:76,ftp:210,photo:'data:image/jpeg;base64,abc',maxHr:180},p);
  expect(edited.id).toBe(p.id); expect(edited.createdAt).toBe(p.createdAt);
  expect(await listProfiles(db)).toHaveLength(1);
  expect(await listRides(rides,edited.id)).toHaveLength(1);
  expect((await listProfiles(db))[0]?.photo).toBe(edited.photo);
});

 it('deleting active profile removes only its rides and selects remaining profile', async () => {
   const db = await fresh();
   const a = await createProfile(db, { name: 'A', kg: 75, ftp: 200 });
   const b = await createProfile(db, { name: 'B', kg: 75, ftp: 200 });
   const rides = new Repo<RideRecord, string>(db, 'rideHistory');
   for (const p of [a,b]) await saveRide(rides, { sessionId: p.id, profileId: p.id, title: 'Ride', result: result(60), completed: true, settings: {} });
   await setActiveProfile(db, a.id); await deleteProfile(db, a.id);
   expect((await listProfiles(db)).map(p => p.id)).toEqual([b.id]);
   expect(await getActiveProfileId(db)).toBe(b.id);
   expect(await listRides(rides, a.id)).toHaveLength(0);
   expect(await listRides(rides, b.id)).toHaveLength(1);
   await deleteProfile(db, b.id); expect(await getActiveProfileId(db)).toBeNull();
   db.close();
 });
