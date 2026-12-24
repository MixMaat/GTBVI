import { civilianIds, civilianVehicles, type CivilianId } from '../../ui/civilian-vehicles';
export const TRAFFIC_WIDTH = 174;
export const TRAFFIC_GAP = 90;
export const TRAFFIC_LIMIT = 3;
export interface TrafficCar {
  x: number; speedKmh: number; desiredKmh: number; angle: number;
  kind: CivilianId; bottom: number;
}
export interface TrafficState { cars: TrafficCar[]; wait: number; serial: number; bag: CivilianId[] }
export function newTraffic(): TrafficState { return { cars: [], wait: 2, serial: 0, bag: [] }; }
export function trafficWidth(car: TrafficCar): number { return civilianVehicles[car.kind].width; }
export function stepTraffic(state: TrafficState, dt: number, roadDelta: number, limit = TRAFFIC_LIMIT, random = Math.random): void {
  if (!(dt > 0) || !Number.isFinite(dt)) return;
  const road = Math.max(0, roadDelta);
  let ceiling = Infinity;
  for (const car of state.cars) {
    const half = trafficWidth(car) / 2;
    const own = Math.max(0, Math.min(car.desiredKmh / 3.6 * 5 * dt, ceiling - half - car.x - road));
    car.x += road + own;
    car.speedKmh = own / (5 * dt) * 3.6;
    car.angle = (car.angle + own / 5 / .34) % (2 * Math.PI);
    ceiling = car.x - half - TRAFFIC_GAP;
  }
  state.cars = state.cars.filter(car => car.x - trafficWidth(car) / 2 < 720);
  state.wait = Math.max(0, state.wait - dt);
  const last = state.cars[state.cars.length - 1];
  if (state.wait !== 0 || state.cars.length >= limit || (last && last.x - trafficWidth(last) / 2 < TRAFFIC_GAP)) return;
  if (!state.bag.length) state.bag = [...civilianIds];
  const kind = state.bag.splice(Math.floor(random() * state.bag.length), 1)[0]!;
  const desiredKmh = 35 + random() * 15;
  state.serial++;
  state.cars.push({ kind, x: -civilianVehicles[kind].width / 2, desiredKmh, speedKmh: desiredKmh, angle: 0, bottom: 284 + random() * 14 });
  state.wait = 1.4 + random() * 2.4;
}
