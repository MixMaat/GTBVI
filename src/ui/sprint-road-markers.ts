// Presentation only. The existing game/server clock determines sprint results.
// A single visual travel coordinate drives the road and every painted marker.
export const SPRINT_MARKER_EVENTS = Array.from({ length: 8 }, (_, i) => [150 + i * 120, 180 + i * 120]).flat();
const crowdOnFloor = new Set(['philips-stadion', 'az-stadion', 'de-kuip', 'colosseum']);

export function sprintMarkerTop(environment: string, top: number, height: number): number {
  // The shared stadium renderer and Colosseum put crowd feet/fence at 28%.
  // Roubaix and the street scenes keep spectators above the road.
  return top + (crowdOnFloor.has(environment) ? .28 * height : 0) + 1;
}

type Approach = { event: number; elapsed: number; travel: number; speed: number };
export class SprintRoadMarkers {
  private readonly anchors = new Map<number, number>();
  private last: { raw: number; time: number; elapsed: number } | undefined;
  private speed = 0;
  private travel = 0;
  private approach: Approach | undefined;

  // Raw travel is the existing positive scenery offset. During the short final
  // approach use one common visual speed so a world-locked stripe also reaches
  // the front wheel on the timed boundary. Never change physical/model distance.
  advance(elapsed: number, raw: number, sampleTime: number, front: number, band: number): number {
    if (![elapsed, raw, sampleTime, front, band].every(Number.isFinite) || front <= 0 || band <= 0) return this.travel;
    if (this.last && raw < this.last.raw) {
      this.anchors.clear(); this.last = undefined; this.speed = 0; this.approach = undefined;
    }
    if (!this.last) {
      this.travel = raw;
      this.last = { raw, time: sampleTime, elapsed };
      return this.travel;
    }
    const previous = this.last;
    // Small backwards server-clock adjustments must not reverse the road.
    const time = Math.max(elapsed, previous.elapsed);
    const rawDelta = raw - previous.raw;
    if (sampleTime > previous.time) this.speed = Math.max(0, rawDelta / (sampleTime - previous.time));
    const a = this.approach;
    if (a) {
      const target = a.travel + a.speed * (Math.min(time, a.event) - a.elapsed);
      if (time >= a.event) {
        const after = time > previous.elapsed ? (time - a.event) / (time - previous.elapsed) : 0;
        this.travel = target + rawDelta * Math.min(1, Math.max(0, after));
        this.approach = undefined;
      } else this.travel = target;
    } else this.travel += rawDelta;
    this.last = { raw, time: Math.max(sampleTime, previous.time), elapsed: time };
    if (!this.approach) {
      const index = SPRINT_MARKER_EVENTS.findIndex(event => event > time && !this.anchors.has(event));
      if (index >= 0) {
        const event = SPRINT_MARKER_EVENTS[index]!;
        const remaining = event - time, lookAhead = index % 2 === 0 ? 12 : 8;
        // Slow riding is allowed: the speed floor is visual only, to fit the
        // stripe's entry into its approach window. At normal cadence it is inert.
        const speed = Math.max(this.speed, (front + band / 2) / lookAhead);
        const x = front - speed * remaining;
        if (remaining <= lookAhead && x + band / 2 >= 0) {
          this.anchors.set(event, x - this.travel);
          this.approach = { event, elapsed: time, travel: this.travel, speed };
        }
      }
    }
    return this.travel;
  }

  positions(width: number, band: number): number[] {
    const visible: number[] = [];
    for (const anchor of this.anchors.values()) {
      const x = anchor + this.travel;
      if (x + band / 2 > 0 && x - band / 2 < width) visible.push(x);
    }
    return visible;
  }

  draw(g: CanvasRenderingContext2D, environment: string, width: number, top: number, height: number, band: number): void {
    const positions = this.positions(width, band);
    if (!positions.length) return;
    const y = sprintMarkerTop(environment, top, height), bottom = top + height;
    if (bottom <= y) return;
    const rowHeight = (bottom - y) / 6;
    g.save();
    g.beginPath(); g.rect(0, y, width, bottom - y); g.clip();
    for (const center of positions) {
      const x = center - band / 2;
      for (let j = 0; j < 6; j++) for (let i = 0; i < 2; i++) {
        g.fillStyle = (i + j) % 2 ? '#fff' : '#000';
        g.fillRect(x + i * band / 2, y + j * rowHeight, band / 2, rowHeight);
      }
      g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 1;
      g.strokeRect(x, y, band, bottom - y);
    }
    g.restore();
  }
}
