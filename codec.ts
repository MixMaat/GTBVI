// Hartslagband (Bluetooth Heart Rate Service 0x180D, meting 0x2A37). Pure functie, geen Bluetooth.
export const HR = { service: 0x180d, measurement: 0x2a37 } as const;

/** Leest een Heart Rate Measurement. Flags bit 0: 0 = uint8 bpm, 1 = uint16 bpm (little endian). */
export function parseHeartRate(dv: DataView): number | null {
  if (dv.byteLength < 2) return null;
  const flags = dv.getUint8(0);
  const bpm = (flags & 0x01) === 0 ? dv.getUint8(1) : (dv.byteLength >= 3 ? dv.getUint16(1, true) : null);
  if (bpm === null || bpm < 25 || bpm > 250) return null;   // onlogische waarden negeren
  return bpm;
}
