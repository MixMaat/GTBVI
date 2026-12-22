// Visual clock only: never advances the game simulation.
export function advanceCycle(phase: number, rpm: number, elapsedMs: number): number {
  const rate = Number.isFinite(rpm) ? Math.max(0, Math.min(250, rpm)) : 0;
  const elapsed = Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs) : 0;
  return (phase + elapsed * rate / 60000) % 1;
}

export class PedalClock {
  private phase = 0;
  private rpm = 0;
  private last = 0;
  sample(now: number): number { return advanceCycle(this.phase, this.rpm, now - this.last); }
  update(rpm: number, active: boolean, now: number): void {
    this.phase = active ? this.sample(now) : 0;
    this.rpm = active ? rpm : 0;
    this.last = now;
  }
  frame(now: number): number { return Math.min(7, Math.floor(this.sample(now) * 8)); }
}

export function animationLoop(draw: () => void): () => void {
  if (typeof requestAnimationFrame !== 'function') return () => {};
  let stopped = false;
  let handle = 0;
  const tick = () => {
    if (stopped) return;
    draw();
    if (!stopped) handle = requestAnimationFrame(tick);
  };
  handle = requestAnimationFrame(tick);
  return () => { stopped = true; cancelAnimationFrame(handle); };
}
