// Opslag van eigen GPX-routes in IndexedDB (store "routes"). Standaardroutes staan in de code en worden niet opgeslagen.
import { Repo } from '../storage/db';
import type { RouteDef } from './types';

export async function bewaarRoute(db: IDBDatabase, route: RouteDef): Promise<void> {
  await new Repo<RouteDef, string>(db, 'routes').put(route);
}
export async function geefRoute(db: IDBDatabase, id: string): Promise<RouteDef | undefined> {
  return new Repo<RouteDef, string>(db, 'routes').get(id);
}
export async function alleEigenRoutes(db: IDBDatabase): Promise<RouteDef[]> {
  return (await new Repo<RouteDef, string>(db, 'routes').all()).filter((r) => r.bron === 'gpx');
}
export async function verwijderRoute(db: IDBDatabase, id: string): Promise<void> {
  await new Repo<RouteDef, string>(db, 'routes').delete(id);
}
