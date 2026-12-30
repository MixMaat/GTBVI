import { civilianIds, civilianVehicles, type CivilianId } from '../ui/civilian-vehicles';
export const TRAFFIC_WIDTH = 174;
export const TRAFFIC_GAP = 240;
export const TRAFFIC_LIMIT = 2;
export const TRAFFIC_SPEED_FACTOR = 2;
export interface TrafficCar {
  x: number; speedKmh: number; desiredKmh: number; angle: number;
  kind: CivilianId; bottom: number;
}
export interface TrafficState { cars: TrafficCar[]; wait: number; serial: number; bag: CivilianId[]; lastKind?: CivilianId; spawnGap: number }
export function newTraffic(): TrafficState { return { cars: [], wait: 2, serial: 0, bag: [], spawnGap: TRAFFIC_GAP }; }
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
  if (state.wait !== 0 || state.cars.length >= limit || (last && last.x - trafficWidth(last) / 2 < state.spawnGap)) return;
  if (!state.bag.length) state.bag = [...civilianIds];
  const eligible = state.bag.filter(kind => kind !== state.lastKind);
  const kind = eligible[Math.floor(random() * eligible.length)]!;
  state.bag.splice(state.bag.indexOf(kind), 1);
  state.lastKind = kind;
  const desiredKmh = (28 + random() * 34) * TRAFFIC_SPEED_FACTOR;
  state.serial++;
  state.cars.push({ kind, x: -civilianVehicles[kind].width / 2, desiredKmh, speedKmh: desiredKmh, angle: 0, bottom: 284 + random() * 14 });
  state.wait = 5 + random() * 13;
  state.spawnGap = TRAFFIC_GAP + random() * 480;
}

/** Analytic coasting of visible cars, without spawning or touching traffic state. */
export function coastTraffic(cars:readonly TrafficCar[], seconds:number, roadDelta:number):TrafficCar[] {
  return cars.map(car=>({...car,x:car.x+roadDelta+car.speedKmh/3.6*5*seconds,angle:(car.angle+car.speedKmh/3.6/.34*seconds)%(2*Math.PI)}));
}
