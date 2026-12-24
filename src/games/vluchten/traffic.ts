// Visual traffic only. Coordinates use the same 5 px/m scale as the road.
export const TRAFFIC_WIDTH = 174;
export const TRAFFIC_GAP = 90;
export const TRAFFIC_LIMIT = 1; // First test: one car at a time.
export interface TrafficCar {
  x: number;
  speedKmh: number;
  desiredKmh: number;
  angle: number;
}
export interface TrafficState { cars: TrafficCar[]; wait: number; serial: number }
export function newTraffic(): TrafficState { return { cars: [], wait: 2, serial: 0 }; }
export function stepTraffic(state: TrafficState, dt: number, roadDelta: number, limit = TRAFFIC_LIMIT): void {
  if (!(dt > 0) || !Number.isFinite(dt)) return;
  const road = Math.max(0, roadDelta);
  // Front to back: a follower cannot pass or approach closer than the minimum gap.
  let ceiling = Infinity;
  for (const car of state.cars) {
    const own = Math.max(0, Math.min(car.desiredKmh / 3.6 * 5 * dt, ceiling - car.x - road));
    car.x += road + own;
    car.speedKmh = own / (5 * dt) * 3.6;
    car.angle = (car.angle + own / 5 / .34) % (2 * Math.PI);
    ceiling = car.x - TRAFFIC_WIDTH - TRAFFIC_GAP;
  }
  state.cars = state.cars.filter(car => car.x - TRAFFIC_WIDTH / 2 < 720);
  state.wait = Math.max(0, state.wait - dt);
  const entry = -TRAFFIC_WIDTH / 2;
  const last = state.cars[state.cars.length - 1];
  if (state.wait === 0 && state.cars.length < limit && (!last || last.x - entry >= TRAFFIC_WIDTH + TRAFFIC_GAP)) {
    const desiredKmh = 35 + (state.serial++ % 4) * 5;
    state.cars.push({ x: entry, desiredKmh, speedKmh: desiredKmh, angle: 0 });
    state.wait = 3;
  }
}
