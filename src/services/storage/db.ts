// Opslagbasis: een dunne, getypeerde laag bovenop IndexedDB. Bewust klein; de repositories
// (profielen, historie, routes, ...) komen in fase 4-5. Hier alleen de fundering en de tests.
export const DB_NAME = 'gtb-v2';
export const SCHEMA_VERSION = 1;

export const STORES = {
  meta: { keyPath: 'key' },
  backups: { keyPath: 'id' },
  profiles: { keyPath: 'id' },
  rideHistory: { keyPath: 'id' },
  records: { keyPath: 'id' },
  routes: { keyPath: 'id' },
  settings: { keyPath: 'key' },
  gameData: { keyPath: ['gameId', 'key'] },
  importLog: { keyPath: 'id' },
} as const;

export type StoreName = keyof typeof STORES;

export function openDb(name: string = DB_NAME, version: number = SCHEMA_VERSION): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(name, version);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const [store, def] of Object.entries(STORES)) {
        if (!db.objectStoreNames.contains(store)) {
          db.createObjectStore(store, { keyPath: def.keyPath as string | string[] });
        }
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB openen mislukt'));
    req.onblocked = () => reject(new Error('IndexedDB geblokkeerd door een andere tab'));
  });
}

function wrap<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB-verzoek mislukt'));
  });
}

/** Repository voor één store. Schrijft met put(): idempotent op de sleutel. */
export class Repo<T extends object, K extends IDBValidKey = string> {
  constructor(private readonly db: IDBDatabase, private readonly store: StoreName) {}

  async get(key: K): Promise<T | undefined> {
    const tx = this.db.transaction(this.store, 'readonly');
    return wrap(tx.objectStore(this.store).get(key)) as Promise<T | undefined>;
  }

  async put(value: T): Promise<void> {
    const tx = this.db.transaction(this.store, 'readwrite');
    await wrap(tx.objectStore(this.store).put(value));
  }

  async delete(key: K): Promise<void> {
    const tx = this.db.transaction(this.store, 'readwrite');
    await wrap(tx.objectStore(this.store).delete(key));
  }

  async all(): Promise<T[]> {
    const tx = this.db.transaction(this.store, 'readonly');
    return wrap(tx.objectStore(this.store).getAll()) as Promise<T[]>;
  }

  async count(): Promise<number> {
    const tx = this.db.transaction(this.store, 'readonly');
    return wrap(tx.objectStore(this.store).count());
  }
}

/**
 * Eigen opslagruimte per spel (ctx.store). Het spel ziet alleen zijn eigen gameId.
 * De sleutel is samengesteld: [gameId, key]. Zo kan een spel nooit andermans gegevens lezen.
 */
export class GameDataStore {
  constructor(private readonly db: IDBDatabase, private readonly gameId: string) {}

  async get<T>(key: string): Promise<T | undefined> {
    const tx = this.db.transaction('gameData', 'readonly');
    const row = await wrap(tx.objectStore('gameData').get([this.gameId, key])) as { value: T } | undefined;
    return row?.value;
  }

  async set<T>(key: string, value: T): Promise<void> {
    const tx = this.db.transaction('gameData', 'readwrite');
    await wrap(tx.objectStore('gameData').put({ gameId: this.gameId, key, value }));
  }
}
