import { civilianIds, civilianVehicles, type CivilianId } from '../ui/civilian-vehicles';
import type { RenderContext } from '../types/game';
export const TRAFFIC_WIDTH = 174;
export const TRAFFIC_GAP = 240;
export const TRAFFIC_LIMIT = 2;
export const TRAFFIC_SPEED_FACTOR = 2;
export interface TrafficCar {
  x: number; speedKmh: number; desiredKmh: number; angle: number;
  kind: CivilianId; bottom: number;
  service?: 'car' | 'bearcat'; lights?: boolean; age?: number;
}
export interface TrafficState { cars: TrafficCar[]; wait: number; serial: number; bag: CivilianId[]; lastKind?: CivilianId; spawnGap: number }
export function newTraffic(): TrafficState { return { cars: [], wait: 2, serial: 0, bag: [], spawnGap: TRAFFIC_GAP }; }
export function trafficWidth(car: TrafficCar): number {
  return car.service === 'bearcat' ? 220 : car.service === 'car' ? 190 : civilianVehicles[car.kind].width;
}
/** Shared rendering for all roads, using the existing sprite geometry. */
export function paintRoadVehicle(rc: Pick<RenderContext, 'sprite' | 'rect'>, car: TrafficCar, x: number, bottom: number, scale: number, left: boolean): void {
  const v = civilianVehicles[car.kind];
  if (!car.service) {
    rc.sprite?.(car.kind, x, bottom, v.width * (v.ground - v.top) / 1536 * scale, left, car.angle);
    return;
  }
  const height = trafficWidth(car) * (car.service === 'bearcat' ? 606 / 1536 : 1 / 2.35) * scale;
  const phase = car.lights ? car.age ?? 0 : undefined;
  const drawn = rc.sprite?.(car.service, x, bottom, height, left, car.angle, phase, true);
  // The Bearcat already has a separate lights layer. The regular car uses
  // the same small roof-light treatment as the existing pursuit renderer.
  if (drawn && car.service === 'car' && phase !== undefined) {
    const blink = Math.floor(phase * 7) % 2;
    const y = bottom - height * .91;
    rc.rect(x - 12 * scale, y - 3 * scale, 11 * scale, 6 * scale, blink ? '#ff304f' : '#a9eaff');
    rc.rect(x + scale, y - 3 * scale, 11 * scale, 6 * scale, blink ? '#a9eaff' : '#168cff');
  }
}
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
    if (car.service) car.age = (car.age ?? 0) + dt;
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
  const service: TrafficCar['service'] = state.serial % 48 === 0 ? 'bearcat' : state.serial % 12 === 0 ? 'car' : undefined;
  const car: TrafficCar = { kind, x: 0, desiredKmh, speedKmh: desiredKmh, angle: 0, bottom: 284 + random() * 14 };
  if (service) {
    car.service = service;
    car.lights = service === 'bearcat' ? state.serial % 96 === 48 : state.serial % 24 === 12;
    car.age = 0;
  }
  car.x = -trafficWidth(car) / 2;
  state.cars.push(car);
  state.wait = 5 + random() * 13;
  state.spawnGap = TRAFFIC_GAP + random() * 480;
}

/** Analytic coasting of visible cars, without spawning or touching traffic state. */
export function coastTraffic(cars:readonly TrafficCar[], seconds:number, roadDelta:number):TrafficCar[] {
  return cars.map(car=>({...car,x:car.x+roadDelta+car.speedKmh/3.6*5*seconds,angle:(car.angle+car.speedKmh/3.6/.34*seconds)%(2*Math.PI),...(car.service ? {age:(car.age??0)+seconds} : {})}));
}
