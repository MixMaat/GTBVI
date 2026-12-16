// Rekenregels voor ROUTE RIJDEN (Fase C). Pure functies: geen Bluetooth, geen DOM.
// Snelheid: bestaande klimSpeed-formule (v1 klimSpeed; gelijk aan riderSpeed van Free Ride).
// Helling: routehelling, gefilterd op max. 0,5 %-punt per seconde (zoals v1-Klimmen). Geen kgFactor.
// Versnelling: telt mee in de weerstand, (versnelling − 12) × 0,35 (zoals v1-Klimmen/Eigen Route).
// Grenzen: −20 % tot +20 %. Buiten de grens wordt begrensd en de begrensde tijd wordt bijgehouden.
import type { RouteDef } from './types';

export const SIM_MAX = 20;
export const SIM_MIN = -20;
export const HELLING_MAX_VERANDERING_PER_S = 0.5;   // %-punt per seconde
export const SIM_VERZEND_INTERVAL_S = 1;            // zoals v1-Klimmen (elke seconde naar de trainer)
export const VERSNELLING_STANDAARD = 12;
export const VERSNELLING_MIN = 1;
export const VERSNELLING_MAX = 24;

export interface SnelheidInvoer {
  readonly speedKmh: number | null;   // echte snelheid van de trainer, als die er is
  readonly power: number | null;
  readonly cadence: number | null;
  readonly kg: number;
}

/** Snelheid in m/s. Formule gelijk aan v1 klimSpeed en Free Ride riderSpeed. */
export function klimSpeed(input: SnelheidInvoer, helling: number): number {
  if (input.speedKmh !== null) return input.speedKmh > 0 ? input.speedKmh / 3.6 : 0;
  const p = input.power ?? 0;
  const cad = input.cadence ?? 0;
  if (p <= 0 || cad <= 0) return 0;              // zonder trappen: stilstand
  const g = helling;
  const den = input.kg * Math.max(0.3, (9.81 * Math.max(0, g)) / 100 + 0.5);
  let v = Math.max(0.8, p / den) * 0.9;
  if (g < 0) v = Math.min(14, Math.max(v, 2 + -g * 0.6)); // afdaling: sneller met trappen
  return v;
}

/** Versnelling → helling-offset (v1: (gear − 12) × 0,35). */
export function versnellingOffset(gear: number): number {
  return (gear - VERSNELLING_STANDAARD) * 0.35;
}

/** Begrenst op de hardwaregrens. */
export function begrensSim(h: number): number {
  return Math.max(SIM_MIN, Math.min(SIM_MAX, h));
}

/** Eén stap van de filter: beweegt van `huidig` naar `doel` met max. 0,5 %-punt per seconde. */
export function filterHelling(huidig: number, doel: number, dt: number): number {
  const stap = Math.max(-HELLING_MAX_VERANDERING_PER_S * dt, Math.min(HELLING_MAX_VERANDERING_PER_S * dt, doel - huidig));
  return huidig + stap;
}

/**
 * Routehelling (%) op afstand x (m). Bron: het hoogteprofiel van de route (standaard én GPX).
 * Helling = hoogteverschil over ±50 m rond x. Geeft null als de route geen hoogteprofiel heeft
 * (dan is er geen helling bekend: nooit verzinnen).
 */
export function routeHellingOp(route: RouteDef, x: number): number | null {
  const pr = route.profile;
  if (!pr || pr.d.length < 2) return null;
  const total = pr.d[pr.d.length - 1]!;
  const hoogteOp = (dist: number): number => {
    const d = pr.d, e = pr.e;
    const c = Math.max(0, Math.min(total, dist));
    let i = 0;
    while (i < d.length - 2 && d[i + 1]! < c) i++;
    const span = d[i + 1]! - d[i]!;
    const t = span > 0 ? (c - d[i]!) / span : 0;
    return e[i]! + (e[i + 1]! - e[i]!) * t;
  };
  const a = Math.max(0, x - 50), b = Math.min(total, x + 50);
  if (b - a <= 0) return 0;
  return ((hoogteOp(b) - hoogteOp(a)) / (b - a)) * 100;
}

/**
 * Geluidsintensiteit van Klimmen en Eigen Route (v1 audioFrame: MI = .2 + .08 · klimGrade()).
 * klimGrade is de gefilterde routehelling (zonder versnelling). Begrensd op 0–1 door de audio-engine.
 */
export function klimIntensiteit(helling: number): number {
  return Math.min(1, Math.max(0, 0.2 + 0.08 * helling));
}
