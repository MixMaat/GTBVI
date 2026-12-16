// Opslag eigen routes (IndexedDB): alleen GPX-routes worden bewaard en teruggelezen; standaardroutes niet.
import { describe, it, expect } from 'vitest';
import { openDb } from '../../src/services/storage/db';
import { bewaarRoute, alleEigenRoutes, verwijderRoute, geefRoute } from '../../src/services/routes/store';
import type { RouteDef } from '../../src/services/routes/types';

let n = 0;
const gpxRoute = (id: string): RouteDef => ({
  id, name: 'Opgeslagen ' + id, bron: 'gpx', fileName: id + '.gpx', distanceM: 5000, ascentM: 80, descentM: 80,
  ascentBron: 'gemeten', maxGradePct: 6, profile: { d: [0, 25], e: [0, 2] }, geo: [[52, 5], [52.0002, 5]], hoogteNotitie: null,
});

describe('opslag eigen routes', () => {
  it('bewaart een GPX-route en leest hem terug', async () => {
    const db = await openDb(`routes-${++n}`);
    await bewaarRoute(db, gpxRoute('g1'));
    expect((await geefRoute(db, 'g1'))?.name).toBe('Opgeslagen g1');
    db.close();
  });

  it('alleEigenRoutes geeft alleen GPX-routes', async () => {
    const db = await openDb(`routes-${++n}`);
    await bewaarRoute(db, gpxRoute('g2'));
    await bewaarRoute(db, { ...gpxRoute('s1'), bron: 'standaard' });
    const lijst = await alleEigenRoutes(db);
    expect(lijst.map((x) => x.id)).toEqual(['g2']);
    db.close();
  });

  it('verwijderen haalt de route weg', async () => {
    const db = await openDb(`routes-${++n}`);
    await bewaarRoute(db, gpxRoute('g3'));
    await verwijderRoute(db, 'g3');
    expect(await geefRoute(db, 'g3')).toBeUndefined();
    db.close();
  });

  it('gegevens blijven bewaard na het heropenen van de database', async () => {
    const name = `routes-persist-${++n}`;
    const db1 = await openDb(name);
    await bewaarRoute(db1, gpxRoute('g4'));
    db1.close();
    const db2 = await openDb(name);
    expect((await geefRoute(db2, 'g4'))?.distanceM).toBe(5000);
    db2.close();
  });
});
