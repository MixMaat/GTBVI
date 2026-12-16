// GPX-import voor ROUTE RIJDEN. Pure functies: geen opslag, geen DOM-schermen.
// Regels: maximaal 10 MB; geldige XML met root <gpx>; minimaal 3 bruikbare punten; ongeldige coördinaten
// worden overgeslagen en geteld; zonder (volledige) hoogte: geen stijging, geen profiel, duidelijke notitie;
// nooit verzinnen. De oorspronkelijke GPX-hoogte wordt niet aangepast; alleen de berekening van de totale
// stijging/daling gebruikt uitvlakking (zie hieronder). Profiel en maximale helling blijven op 25 m.
import type { RouteDef, RouteProfile } from './types';

export const GPX_MAX_BYTES = 10 * 1024 * 1024;
export const GPX_MIN_PUNTEN = 3;
/** Afstand tussen de hervemonsterde punten voor coördinaten, profiel en maximale helling (zoals v1). */
export const RESAMPLE_M = 25;
/** Venster voor de maximale stijging, om ruis in hoogtegegevens te dempen. */
export const GRADE_VENSTER_M = 100;
/** Bemonstering voor de stijgingsberekening (fijner dan 25 m, zodat korte klimmetjes zichtbaar blijven). */
export const STIJGING_STAP_M = 5;
/** Uitvlakvenster voor de stijging: gemiddelde over ±25 m rond elk punt (≈ 50 m). Besluit eigenaar: variant D. */
export const STIJGING_VENSTER_M = 50;
/** Stijgingsdrempel: hoogte moet minimaal 3 m boven het laatst geaccepteerde niveau uitkomen. Besluit eigenaar. */
export const STIJGING_DREMPEL_M = 3;

export type GpxFoutCode = 'te-groot' | 'ongeldig-xml' | 'geen-gpx' | 'te-weinig-punten';
export type GpxResultaat =
  | { readonly ok: true; readonly route: RouteDef; readonly overgeslagenPunten: number }
  | { readonly ok: false; readonly code: GpxFoutCode; readonly bericht: string };

interface Punt { lat: number; lon: number; ele: number | null }
interface Hervemonstering { dist: number[]; lat: number[]; lon: number[]; ele: number[] }

const R = 6371000;
export function haversine(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const toR = (x: number) => (x * Math.PI) / 180;
  const dLat = toR(bLat - aLat), dLon = toR(bLon - aLon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toR(aLat)) * Math.cos(toR(bLat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

const fout = (code: GpxFoutCode, bericht: string) => ({ ok: false as const, code, bericht });

/** Hervemonsteren op een vaste stap: coördinaten (lineair) en hoogte (alleen als volledig beschikbaar). */
function hervemonster(punten: Punt[], cum: number[], totaal: number, stap: number, metHoogte: boolean): Hervemonstering {
  const out: Hervemonstering = { dist: [], lat: [], lon: [], ele: [] };
  for (let s = 0; ; s += stap) {
    const x = Math.min(s, totaal);
    let j = 0;
    while (j < cum.length - 2 && cum[j + 1]! < x) j++;
    const span = cum[j + 1]! - cum[j]!;
    const t = span > 0 ? (x - cum[j]!) / span : 0;
    const a = punten[j]!, b = punten[j + 1]!;
    out.dist.push(x);
    out.lat.push(a.lat + (b.lat - a.lat) * t);
    out.lon.push(a.lon + (b.lon - a.lon) * t);
    if (metHoogte) out.ele.push(a.ele! + (b.ele! - a.ele!) * t);
    if (x >= totaal) break;
  }
  return out;
}

/**
 * Gemiddelde over ±halfSamples rond elk punt. Aan de randen wordt via een puntspiegeling (om het begin- of
 * eindpunt) doorgerekend, zodat een lineaire helling niet vertekend wordt. Afgekapte vensters gaven
 * ±2 m verlies aan de randen.
 */
function uitvlakken(e: number[], halfSamples: number): number[] {
  const n = e.length;
  const waarde = (j: number): number => {
    if (j < 0) return 2 * e[0]! - e[-j]!;
    if (j >= n) return 2 * e[n - 1]! - e[2 * (n - 1) - j]!;
    return e[j]!;
  };
  return e.map((_, i) => {
    let som = 0;
    for (let k = i - halfSamples; k <= i + halfSamples; k++) som += waarde(k);
    return som / (2 * halfSamples + 1);
  });
}

/**
 * Totale stijging met drempel (hysteresis): telt pas een stijging wanneer de hoogte minimaal `drempel`
 * boven het laatst geaccepteerde niveau uitkomt. Een gedaalde hoogte zet het niveau opnieuw. Zo wordt
 * dezelfde hoogteverandering niet dubbel geteld.
 */
function telStijging(s: number[], drempel: number): number {
  let up = 0;
  let ref = s[0]!, cur = s[0]!;
  for (let i = 1; i < s.length; i++) {
    const h = s[i]!;
    if (h > cur) cur = h;
    if (cur - ref >= drempel) {
      up += cur - ref;
      ref = cur;
    } else if (h < ref) {
      ref = h;
      cur = h;
    }
  }
  // eindrest: een stijging aan het eind van de route die onder de drempel bleef, telt mee (max. drempel)
  if (cur > ref) up += cur - ref;
  return up;
}

export function parseGpx(xml: string, fileName: string): GpxResultaat {
  const bytes = new TextEncoder().encode(xml).length;
  if (bytes > GPX_MAX_BYTES) return fout('te-groot', 'Het GPX-bestand is groter dan 10 MB.');

  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length > 0) return fout('ongeldig-xml', 'Dit bestand is geen geldige XML.');
  const root = doc.documentElement;
  if (!root || root.localName !== 'gpx') return fout('geen-gpx', 'Dit bestand is geen GPX-bestand (root-element <gpx> ontbreekt).');

  // trkpt heeft voorrang; anders rtept
  const kandidaten = doc.getElementsByTagName('trkpt').length > 0
    ? Array.from(doc.getElementsByTagName('trkpt'))
    : Array.from(doc.getElementsByTagName('rtept'));
  let overgeslagen = 0;
  const punten: Punt[] = [];
  for (const n of kandidaten) {
    const lat = Number(n.getAttribute('lat')), lon = Number(n.getAttribute('lon'));
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      overgeslagen++;
      continue;
    }
    const eEl = n.getElementsByTagName('ele')[0];
    const ele = eEl && eEl.textContent?.trim() !== '' ? Number(eEl.textContent) : NaN;
    punten.push({ lat, lon, ele: Number.isFinite(ele) ? ele : null });
  }
  if (punten.length < GPX_MIN_PUNTEN) return fout('te-weinig-punten', `Er zijn minstens ${GPX_MIN_PUNTEN} bruikbare routepunten nodig.`);

  // afstand over de punten (dubbele punten tellen niet mee)
  const cum: number[] = [0];
  const uniek: Punt[] = [punten[0]!];
  for (let i = 1; i < punten.length; i++) {
    const p = punten[i]!, q = uniek[uniek.length - 1]!;
    const d = haversine(q.lat, q.lon, p.lat, p.lon);
    if (d === 0) continue;
    cum.push(cum[cum.length - 1]! + d);
    uniek.push(p);
  }
  const totaal = cum[cum.length - 1]!;
  if (totaal <= 0 || uniek.length < 2) return fout('te-weinig-punten', 'De route heeft geen lengte.');

  const allEle = uniek.every((p) => p.ele !== null);
  const someEle = uniek.some((p) => p.ele !== null);
  const hoogteNotitie = allEle ? null
    : someEle ? 'De hoogtegegevens in dit bestand zijn onvolledig. Er wordt geen stijging of hoogteprofiel getoond.'
    : 'Dit GPX-bestand bevat geen hoogtegegevens. Er wordt geen stijging of hoogteprofiel getoond.';

  // coördinaten en profiel op 25 m (ongewijzigd; het profiel krijgt geen uitvlakking)
  const h25 = hervemonster(uniek, cum, totaal, RESAMPLE_M, allEle);
  const geo: [number, number][] = h25.lat.map((la, i) => [la, h25.lon[i]!]);

  let ascentM: number | null = null, descentM: number | null = null, maxGradePct: number | null = null;
  let profile: RouteProfile | null = null;
  if (allEle) {
    // totale stijging/daling: fijne bemonstering, uitvlakking over ±25 m, dan drempel 3 m (variant D)
    const fijn = hervemonster(uniek, cum, totaal, STIJGING_STAP_M, true);
    const half = Math.round(STIJGING_VENSTER_M / 2 / STIJGING_STAP_M);
    const glad = uitvlakken(fijn.ele, half);
    ascentM = Math.round(telStijging(glad, STIJGING_DREMPEL_M));
    descentM = Math.round(telStijging(glad.map((v) => -v), STIJGING_DREMPEL_M));

    // maximale stijging over 100 m (ongewijzigd, op het 25 m-profiel)
    const ele = h25.ele;
    const stap = Math.max(1, Math.round(GRADE_VENSTER_M / RESAMPLE_M));
    let max: number | null = null;
    for (let i = 0; i + stap < ele.length; i++) {
      const dd = h25.dist[i + stap]! - h25.dist[i]!;
      if (dd <= 0) continue;
      const g = ((ele[i + stap]! - ele[i]!) / dd) * 100;
      if (max === null || g > max) max = g;
    }
    maxGradePct = max === null ? null : Math.round(max * 10) / 10;
    profile = { d: h25.dist.map((v) => Math.round(v)), e: ele.map((v) => Math.round(v * 10) / 10) };
  }

  const naam = doc.getElementsByTagName('name')[0]?.textContent?.trim()
    || fileName.replace(/\.gpx$/i, '').trim()
    || 'Eigen route';

  const route: RouteDef = {
    id: 'gpx-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8),
    name: naam,
    bron: 'gpx',
    fileName,
    distanceM: Math.round(totaal),
    ascentM,
    descentM,
    ascentBron: allEle ? 'gemeten' : null,
    maxGradePct,
    profile,
    geo,
    hoogteNotitie,
  };
  return { ok: true, route, overgeslagenPunten: overgeslagen };
}
