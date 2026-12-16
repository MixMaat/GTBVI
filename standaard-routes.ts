// Standaardroutes als RouteDef. Stijging en profiel komen uit de segmenten (routeprofiel), niet uit gemeten hoogte.
import type { RouteDef, RouteProfile } from './types';
import { STANDAARD_ROUTES, type StandaardRoute } from './standaard';

/** Hoogteprofiel uit de segmenten, zoals v1 (integratie van de helling elke 10 m). */
function profielUitSegmenten(r: StandaardRoute): RouteProfile {
  const d: number[] = [], e: number[] = [];
  const total = r.segs.reduce((a, s) => a + s.len, 0);
  let h = 0, st = 0, idx = 0;
  for (let x = 0; x <= total; x += 10) {
    while (idx < r.segs.length - 1 && x >= st + r.segs[idx]!.len) { st += r.segs[idx]!.len; idx++; }
    d.push(x); e.push(Math.round(h * 10) / 10);
    h += (r.segs[idx]!.g / 100) * 10;
  }
  return { d, e };
}

export function standaardRouteDef(r: StandaardRoute): RouteDef {
  const distanceM = r.segs.reduce((a, s) => a + s.len, 0);
  const ascentM = Math.round(r.segs.reduce((a, s) => a + (s.len * Math.max(0, s.g)) / 100, 0));
  const descentM = Math.round(r.segs.reduce((a, s) => a + (s.len * Math.max(0, -s.g)) / 100, 0));
  const maxGradePct = Math.max(...r.segs.map((s) => s.g));
  return {
    id: r.id,
    name: r.name,
    bron: 'standaard',
    fileName: null,
    distanceM,
    ascentM,
    descentM,
    ascentBron: 'routeprofiel',
    maxGradePct,
    profile: profielUitSegmenten(r),
    geo: null,
    hoogteNotitie: null,
  };
}

export const STANDAARD_ROUTE_DEFS: readonly RouteDef[] = STANDAARD_ROUTES.map(standaardRouteDef);
