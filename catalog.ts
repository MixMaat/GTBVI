// Routecatalogus: zoeken, filteren, sorteren. Pure functies op RouteDef-lijsten.
// Regel: een ontbrekende waarde (null) wordt nooit als 0 behandeld. Bij een actief hoogtefilter vallen
// routes zonder hoogte-informatie buiten het resultaat, en bij sorteren komen ze altijd achteraan.
import type { RouteDef } from './types';

export type RouteType = 'alle' | 'standaard' | 'gpx';
export interface RouteFilter {
  readonly minKm?: number;
  readonly maxKm?: number;
  readonly minStijging?: number;
  readonly maxStijging?: number;
  readonly type?: RouteType;
}
export type SorteerSleutel = 'afstand' | 'hoogte' | 'naam' | 'laatst';

export function zoek(routes: readonly RouteDef[], zoekterm: string): RouteDef[] {
  const q = zoekterm.trim().toLowerCase();
  if (q === '') return [...routes];
  return routes.filter((r) => r.name.toLowerCase().includes(q));
}

export function filter(routes: readonly RouteDef[], f: RouteFilter): RouteDef[] {
  return routes.filter((r) => {
    const km = r.distanceM / 1000;
    if (f.minKm !== undefined && km < f.minKm) return false;
    if (f.maxKm !== undefined && km > f.maxKm) return false;
    if (f.minStijging !== undefined || f.maxStijging !== undefined) {
      if (r.ascentM === null) return false;                     // onbekend valt buiten een hoogtefilter
      if (f.minStijging !== undefined && r.ascentM < f.minStijging) return false;
      if (f.maxStijging !== undefined && r.ascentM > f.maxStijging) return false;
    }
    if (f.type && f.type !== 'alle' && r.bron !== f.type) return false;
    return true;
  });
}

/**
 * Sorteren. `laatst` gebruikt een kaart routeId -> tijdstip (ms) van de laatste rit.
 * Onbekende waarden staan altijd achteraan, ongeacht de richting.
 */
export function sorteer(
  routes: readonly RouteDef[],
  sleutel: SorteerSleutel,
  richting: 'oplopend' | 'aflopend' = 'oplopend',
  laatstGereden: ReadonlyMap<string, number> = new Map(),
): RouteDef[] {
  const waarde = (r: RouteDef): number | string | null => {
    switch (sleutel) {
      case 'afstand': return r.distanceM;
      case 'hoogte': return r.ascentM;
      case 'naam': return r.name.toLowerCase();
      case 'laatst': return laatstGereden.get(r.id) ?? null;
    }
  };
  const sign = richting === 'oplopend' ? 1 : -1;
  return [...routes].sort((a, b) => {
    const va = waarde(a), vb = waarde(b);
    if (va === null && vb === null) return a.name.localeCompare(b.name);
    if (va === null) return 1;
    if (vb === null) return -1;
    if (typeof va === 'string' && typeof vb === 'string') return sign * va.localeCompare(vb);
    return sign * ((va as number) - (vb as number));
  });
}
