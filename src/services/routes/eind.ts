// Eindblok van het ritscherm: resterende afstand en geschatte tijd tot het einde (ROUTE RIJDEN).
// Tijd is alleen een schatting als er een snelheid is; zonder snelheid geen tijd (nooit verzinnen).
/** Tijd in mm:ss, of u:mm:ss vanaf een uur. */
export function formatTijd(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const u = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return u > 0 ? `${u}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
}

/** Geschatte resttijd in seconden, of null als die niet betrouwbaar is (snelheid ontbreekt of is nul). */
export function resttijdSec(restM: number, snelheidKmh: number | null): number | null {
  if (snelheidKmh === null || !(snelheidKmh > 0.5)) return null;
  return restM / (snelheidKmh / 3.6);
}
