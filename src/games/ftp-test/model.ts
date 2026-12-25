// FTP-test (v1.7.0, ERG-ramp): pure rekenregels. Geen Bluetooth, geen DOM.
// Bron: wanted-ride/index.html, ftpStart / rampTick / ftpEnd (regel 2062–2110, 2342–2360).

/** Startvermogen van de ramp (W). */
export const RAMP_START_W = 100;
/** Verhoging per rampstap (W). */
export const RAMP_STAP_W = 20;
/** Duur van één rampstap (s). */
export const RAMP_INTERVAL_S = 60;
/** Standaardduur van de test (s): 20 minuten, de enige duur in v1. */
export const DUUR_S = 1200;
/** Cadansgrens (rpm) waaronder de cadansstop telt. */
export const CADANS_GRENS = 60;
/** Hoe lang de cadans onder de grens moet zijn om te stoppen (s). */
export const CADANS_TIJD_S = 5;
/** FTP = dit deel van de laatst voltooide rampstap. */
export const FTP_FACTOR = 0.75;
/** Geldige FTP-grenzen (W). Buiten deze grenzen wordt geen resultaat opgeleverd. */
export const FTP_MIN = 50;
export const FTP_MAX = 600;

/** Doelvermogen op tijdstip t (s): 100 W, +20 W elke 60 s. */
export function rampDoel(t: number): number {
  return RAMP_START_W + RAMP_STAP_W * Math.floor(Math.max(0, t) / RAMP_INTERVAL_S);
}

/**
 * Laatst volledig voltooide rampstap op tijdstip t (W). Een stap telt pas als hij volledig is gereden:
 * zolang de huidige stap loopt, is de vorige de laatst voltooide. Nog geen voltooide stap → 0.
 */
export function laatsteVoltooideStap(t: number): number {
  const voltooid = Math.floor(Math.max(0, t) / RAMP_INTERVAL_S);
  return voltooid >= 1 ? RAMP_START_W + RAMP_STAP_W * (voltooid - 1) : 0;
}

/** FTP uit de laatst voltooide stap. Null bij geen stap of buiten de geldige grenzen. */
export function ftpUitStap(stap: number): number | null {
  if (stap <= 0) return null;
  const ftp = Math.round(FTP_FACTOR * stap);
  return ftp >= FTP_MIN && ftp <= FTP_MAX ? ftp : null;
}

/**
 * Bijwerken van de cadansteller. Telt alleen na de eerste 60 s (v1: FT.t > 60) en alleen zolang de cadans
 * onder de grens ligt. Herstel van de cadans zet de teller terug op 0.
 */
export function volgendeLaagTijd(laag: number, t: number, dt: number, cadans: number): number {
  return t > RAMP_INTERVAL_S && cadans < CADANS_GRENS ? laag + dt : 0;
}

/** Stopt de test door lage cadans? */
export function cadansStop(laag: number): boolean {
  return laag >= CADANS_TIJD_S;
}

/** W/kg, afgerond op twee decimalen. */
export function wattPerKg(ftp: number, kg: number): number {
  return kg > 0 ? Math.round((ftp / kg) * 100) / 100 : 0;
}

/** Muziekintensiteit van de FTP-test (v1: MI = .5·cf + .5·pf; cf = cadans/100, pf = vermogen/FTP/1,2). */
export function ftpMuziekIntensiteit(power: number, cadans: number, ftp: number): number {
  const cf = Math.min(1, Math.max(0, cadans) / 100);
  const pf = ftp > 0 ? Math.min(1, Math.max(0, power) / ftp / 1.2) : 0;
  return 0.5 * cf + 0.5 * pf;
}

export const WARMUP_S = 300;
export const COOLDOWN_S = 180;
// Conservative application ceiling; actual trainer capability is not exposed by the adapter.
export const MAX_TEST_W = 800;

/** Visual only: previous FTP never changes the ramp. */
export function ftpStars(target: number, previousFtp: number): number {
  const ratio = target / (previousFtp > 0 ? previousFtp : 200);
  return ratio < .6 ? 1 : ratio < .8 ? 2 : ratio < 1 ? 3 : ratio < 1.15 ? 4 : ratio < 1.3 ? 5 : 6;
}
export const BUSTED_S = 5;
