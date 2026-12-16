import { describe, it, expect } from 'vitest';
import { openDb, Repo, GameDataStore, STORES } from '../../src/services/storage/db';
import 'fake-indexeddb/auto';

let dbCounter = 0;
const freshName = () => `test-db-${++dbCounter}`;

describe('opslagbasis (IndexedDB)', () => {
  it('maakt alle stores aan bij de eerste keer openen', async () => {
    const db = await openDb(freshName());
    for (const name of Object.keys(STORES)) expect(db.objectStoreNames.contains(name)).toBe(true);
    db.close();
  });

  it('Repo: put, get, all, count en delete', async () => {
    const db = await openDb(freshName());
    const repo = new Repo<{ id: string; naam: string }>(db, 'profiles');
    await repo.put({ id: 'a', naam: 'Anna' });
    await repo.put({ id: 'b', naam: 'Bas' });
    expect(await repo.get('a')).toEqual({ id: 'a', naam: 'Anna' });
    expect(await repo.count()).toBe(2);
    await repo.delete('a');
    expect((await repo.all()).map((p) => p.id)).toEqual(['b']);
    db.close();
  });

  it('put is idempotent: twee keer schrijven geeft geen duplicaat', async () => {
    const db = await openDb(freshName());
    const repo = new Repo<{ id: string; v: number }>(db, 'records');
    await repo.put({ id: 'x', v: 1 });
    await repo.put({ id: 'x', v: 2 });
    expect(await repo.count()).toBe(1);
    expect((await repo.get('x'))?.v).toBe(2);
    db.close();
  });

  it('een spel ziet alleen zijn eigen opslag (namespace op gameId)', async () => {
    const db = await openDb(freshName());
    const a = new GameDataStore(db, 'sprint8');
    const b = new GameDataStore(db, 'vluchten');
    await a.set('instellingen', { duur: 30 });
    await b.set('instellingen', { duur: 480 });
    expect(await a.get<{ duur: number }>('instellingen')).toEqual({ duur: 30 });
    expect(await b.get<{ duur: number }>('instellingen')).toEqual({ duur: 480 });
    expect(await a.get('onbestaand')).toBeUndefined();
    db.close();
  });
});
