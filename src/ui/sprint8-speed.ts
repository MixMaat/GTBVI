// Presentation only: no game state or network traffic.
export function speedText(speed: unknown): string {
  return typeof speed === 'number' && Number.isFinite(speed) && speed >= 0
    ? `${speed.toFixed(1).replace('.', ',')} km/u` : '— km/u';
}

// Same default gearing as Sprint 8 solo when the trainer has no speed sensor.
export function onlineSpeed(speed: number | null, cadence: number | null): number | null {
  if (speed !== null && Number.isFinite(speed) && speed >= 0) return speed;
  return cadence !== null && Number.isFinite(cadence) && cadence >= 0
    ? cadence * (0.9 + 0.07 * 6) * 0.35 : null;
}
