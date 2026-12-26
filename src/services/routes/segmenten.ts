// Segmenten van een route (ROUTE RIJDEN, v1-stijl ritscherm). Afgeleid uit het hoogteprofiel; niets verzonnen.
// Een segment is een aaneengesloten stuk met ongeveer dezelfde helling (gemiddeld per stuk, afgerond op 0,5 %).
// Een route zonder hoogteprofiel heeft geen segmenten (lege lijst): het scherm toont dan geen helling.
import type { RouteDef } from './types';
import { routeHellingOp } from './ritmodel';

export interface Segment {
  readonly startM: number;
  readonly lenM: number;
  readonly gradePct: number;   // gemiddelde helling van het segment, afgerond op 0,5
}

/** Bemonstering voor het zoeken naar segmenten (m). */
const STAP_M = 25;
/** Een segment wordt niet korter dan dit (m); kortere stukjes worden bij het vorige gevoegd. */
export const SEGMENT_MIN_M = 200;
/** Hellingsverschil waarboven een nieuw segment begint (%-punt). */
export const SEGMENT_SPRONG_PCT = 2;

const afronden = (g: number) => Math.round(g * 2) / 2;

export function segmentenVan(route: RouteDef): Segment[] {
  if (!route.profile) return [];
  if (route.ascentBron === 'routeprofiel' && route.segmentNames?.length === route.profile.d.length-1) {
    const p = route.profile;
    return p.d.slice(1).map((end,i) => ({startM:p.d[i]!,lenM:end-p.d[i]!,gradePct:afronden((p.e[i+1]!-p.e[i]!)/(end-p.d[i]!)*100)}));
  }
  const total = route.distanceM;
  if (total <= 0) return [];
  // helling per stap (gemiddeld over ±50 m via routeHellingOp)
  const stappen: { x: number; g: number }[] = [];
  for (let x = 0; x < total; x += STAP_M) {
    const mid = Math.min(total, x + STAP_M / 2);
    stappen.push({ x, g: routeHellingOp(route, mid) ?? 0 });
  }
  if (stappen.length === 0) return [];
  // lopen samenvoegen zolang de helling dicht bij het gemiddelde blijft
  type Run = { start: number; end: number; som: number; n: number };
  const runs: Run[] = [];
  for (const s of stappen) {
    const last = runs[runs.length - 1];
    const gem = last ? last.som / last.n : 0;
    if (last && Math.abs(s.g - gem) < SEGMENT_SPRONG_PCT) {
      last.end = s.x + STAP_M; last.som += s.g; last.n += 1;
    } else {
      runs.push({ start: s.x, end: s.x + STAP_M, som: s.g, n: 1 });
    }
  }
  // te korte stukjes bij het vorige voegen
  const samen: Run[] = [];
  for (const r of runs) {
    const lengte = Math.min(r.end, total) - r.start;
    const vorige = samen[samen.length - 1];
    if (vorige && (lengte < SEGMENT_MIN_M || vorige.end - vorige.start < SEGMENT_MIN_M)) {
      vorige.end = r.end; vorige.som += r.som; vorige.n += r.n;
    } else {
      samen.push({ ...r });
    }
  }
  return samen.map((r) => {
    const end = Math.min(r.end, total);
    return { startM: Math.round(r.start), lenM: Math.round(end - r.start), gradePct: afronden(r.som / r.n) };
  });
}
