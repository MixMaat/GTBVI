// FTMS-codec (Fitness Machine Service, Bluetooth SIG). Pure functies: bytes <-> waarden. Geen Bluetooth hier.
// Gebaseerd op het protocol dat ook de v1-app gebruikt (getest op KICKR CORE 2 / Zwift Ride in v1).

export const FTMS = {
  service: 0x1826,
  indoorBikeData: 0x2ad2,
  controlPoint: 0x2ad9,
  heartRateService: 0x180d,   // niet in fase 3 (zie ARCHITECTURE)
} as const;

/** Control Point opcodes die de app gebruikt. */
export const OP = {
  requestControl: 0x00,
  startOrResume: 0x07,
  stopOrPause: 0x08,
  setTargetPower: 0x05,
  setIndoorBikeSimulation: 0x11,
  response: 0x80,
} as const;

/** Resultaatcodes in een Control Point-antwoord. */
export const RESULT = {
  success: 0x01,
  notSupported: 0x02,
  invalidParameter: 0x03,
  operationFailed: 0x04,
  controlNotPermitted: 0x05,
} as const;

export interface BikeSample {
  readonly speedKmh: number | null;
  readonly cadenceRpm: number | null;
  readonly powerW: number | null;
  readonly heartRateBpm: number | null;
}

export class FrameError extends Error {}

/**
 * Leest een Indoor Bike Data-frame. Volgt de FTMS-volgorde van de velden per vlag.
 * Gooit FrameError bij een te korte of onlogische frame (die dan genegeerd wordt).
 */
export function parseIndoorBikeData(dv: DataView): BikeSample {
  if (dv.byteLength < 2) throw new FrameError('frame te kort voor vlagveld');
  const flags = dv.getUint16(0, true);
  let o = 2;
  const need = (n: number) => { if (o + n > dv.byteLength) throw new FrameError(`frame te kort (vlag ${flags.toString(2)})`); };

  let speedKmh: number | null = null;
  let cadenceRpm: number | null = null;
  let powerW: number | null = null;
  let heartRateBpm: number | null = null;

  // bit 0 = 0 betekent: snelheid aanwezig (uint16, 0.01 km/u)
  if ((flags & 0x0001) === 0) { need(2); speedKmh = dv.getUint16(o, true) / 100; o += 2; }
  if (flags & 0x0002) { need(2); o += 2; }                       // gemiddelde snelheid (niet gebruikt)
  if (flags & 0x0004) { need(2); cadenceRpm = dv.getUint16(o, true) / 2; o += 2; }   // 0.5 rpm
  if (flags & 0x0008) { need(2); o += 2; }                       // gemiddelde cadans
  if (flags & 0x0010) { need(3); o += 3; }                       // totale afstand (uint24)
  if (flags & 0x0020) { need(2); o += 2; }                       // weerstandsniveau
  if (flags & 0x0040) { need(2); powerW = dv.getInt16(o, true); o += 2; }           // sint16, W
  if (flags & 0x0080) { need(2); o += 2; }                       // gemiddeld vermogen
  if (flags & 0x0100) { need(5); o += 5; }                       // verbruikte energie
  if (flags & 0x0200) { need(1); heartRateBpm = dv.getUint8(o); o += 1; }
  return { speedKmh, cadenceRpm, powerW, heartRateBpm };
}

// ---- Control Point-opdrachten (bytes) ----

export function cpRequestControl(): Uint8Array {
  return Uint8Array.of(OP.requestControl);
}

export function cpStartOrResume(): Uint8Array {
  return Uint8Array.of(OP.startOrResume);
}

/** Stop = 0x08 met parameter 0x01. (Pauze = 0x02.) Dit is de veilige stand. */
export function cpStop(): Uint8Array {
  return Uint8Array.of(OP.stopOrPause, 0x01);
}

export const ERG_MAX_W = 2000;

/** ERG-doel: sint16 in watt, begrensd op 0 … 2000 W. */
export function cpSetTargetPower(watts: number): Uint8Array {
  if (!Number.isFinite(watts)) throw new RangeError('vermogen is geen getal');
  const w = Math.min(ERG_MAX_W, Math.max(0, Math.round(watts)));
  return Uint8Array.of(OP.setTargetPower, w & 0xff, (w >> 8) & 0xff);
}

/**
 * SIM-modus: wind 0 (sint16, 0.001 m/s), helling (sint16, 0.01 %), crr 0x33 (0.0001),
 * cw 0x33 (0.01 kg/m). Helling wordt begrensd op −20 … +20 %.
 */
export function cpSetSimulation(gradePercent: number): Uint8Array {
  if (!Number.isFinite(gradePercent)) throw new RangeError('helling is geen getal');
  const g = Math.round(Math.min(20, Math.max(-20, gradePercent)) * 100);
  const u = g & 0xffff;
  return Uint8Array.of(OP.setIndoorBikeSimulation, 0, 0, u & 0xff, (u >> 8) & 0xff, 0x33, 0x33);
}

export interface CpResponse {
  readonly requestOpcode: number;
  readonly result: number;
}

/** Leest een Control Point-indicatie: [0x80, opcode, resultaat]. Null als het geen antwoord is. */
export function parseCpResponse(dv: DataView): CpResponse | null {
  if (dv.byteLength < 3 || dv.getUint8(0) !== OP.response) return null;
  return { requestOpcode: dv.getUint8(1), result: dv.getUint8(2) };
}
