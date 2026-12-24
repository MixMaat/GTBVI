// Presentation only: independent of singleplayer and authoritative race distances.
export function scenerySpeed(cadence: number, sprint: boolean): number {
  return Math.max(30, cadence) * (sprint ? 6.5 : 1.6);
}
export function riderGap(own: number, rival: number, sprint: boolean): number {
  // The riders face left, so a leading opponent belongs left of the local rider.
  return sprint ? Math.max(-440, Math.min(440, (own - rival) * 4)) : 0;
}
export function pedalFrame(previous: number, cadence: number, dt: number): number {
  return (previous + Math.max(0, cadence) / 60 * 8 * dt) % 8;
}

export function recoveryGap(initial: number, seconds: number): number {
  const t = Math.max(0, Math.min(1, seconds / 4));
  return initial * (1 - t*t*(3-2*t));
}
export function clockText(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds - 1e-8));
  return `${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;
}
