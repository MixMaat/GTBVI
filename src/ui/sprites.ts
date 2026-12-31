import { civilianVehicles, isCivilian } from './civilian-vehicles';
import { advanceCycle, PedalClock, animationLoop } from './animation-clock';
// Side-view sprites. Coordinates refer to the centre of the bottom edge.
const urls = {
  civilianConvertible: new URL('../assets/sprites/civilian-convertible-red.webp', import.meta.url).href,
  civilianSedan: new URL('../assets/sprites/civilian-sedan-darkblue.webp', import.meta.url).href,
  civilianSuv: new URL('../assets/sprites/civilian-suv-white.webp', import.meta.url).href,
  civilianTaxi: new URL('../assets/sprites/civilian-taxi-yellow.webp', import.meta.url).href,
  civilianMusclecar: new URL('../assets/sprites/civilian-musclecar-purple.webp', import.meta.url).href,
  civilianSportcar: new URL('../assets/sprites/civilian-sportcar-turquoise.webp', import.meta.url).href,
  adrenaline: new URL('../assets/sprites/powerup-adrenaline.webp', import.meta.url).href,
  smoke: new URL('../assets/sprites/powerup-smoke.webp', import.meta.url).href,
  siren: new URL('../assets/sprites/powerup-siren.webp', import.meta.url).href,
  roadblock: new URL('../assets/sprites/powerup-roadblock.webp', import.meta.url).href,
  shopBuilding: new URL('../assets/scenery/escape-shop-building.webp', import.meta.url).href,
  shopWoman: new URL('../assets/scenery/escape-shop-woman.webp', import.meta.url).href,
  shopkeeper: new URL('../assets/scenery/escape-shop-shopkeeper.webp', import.meta.url).href,
  shopWitness: new URL('../assets/scenery/escape-shop-witness.webp', import.meta.url).href,
  shopCaller: new URL('../assets/scenery/escape-shop-caller.webp', import.meta.url).href,
  shopLoot: new URL('../assets/scenery/escape-shop-loot.webp', import.meta.url).href,
  helicopter: new URL('../assets/sprites/police-helicopter.webp', import.meta.url).href,
  player: new URL('../assets/sprites/cyclist-player.webp', import.meta.url).href,
  opponent: new URL('../assets/sprites/cyclist-opponent.webp', import.meta.url).href,
  fugitive: new URL('../assets/sprites/cyclist-fugitive.webp', import.meta.url).href,
  police: new URL('../assets/sprites/cyclist-police.webp', import.meta.url).href,
  'police-dsi': new URL('../assets/sprites/cyclist-police-dsi.webp', import.meta.url).href,
  bearcat: new URL('../assets/sprites/police-bearcat.webp', import.meta.url).href,
  car: new URL('../assets/sprites/police-car.webp', import.meta.url).href,
};
export type SpriteId = keyof typeof urls | Exclude<CyclistId, 'player' | 'police' | 'fugitive'>;
const pedalUrls = {
  player: new URL('../assets/sprites/cyclist-player-pedals.webp', import.meta.url).href,
  maya: new URL('../assets/sprites/cyclist-maya-pedals.webp', import.meta.url).href,
  dante: new URL('../assets/sprites/cyclist-dante-pedals.webp', import.meta.url).href,
  axel: new URL('../assets/sprites/cyclist-axel-pedals.webp', import.meta.url).href,
  luna: new URL('../assets/sprites/cyclist-luna-pedals.webp', import.meta.url).href,
  victor: new URL('../assets/sprites/cyclist-victor-pedals.webp', import.meta.url).href,
  kai: new URL('../assets/sprites/cyclist-kai-pedals.webp', import.meta.url).href,
  sofia: new URL('../assets/sprites/cyclist-sofia-pedals.webp', import.meta.url).href,
  'police-dsi': new URL('../assets/sprites/cyclist-police-dsi-pedals.webp', import.meta.url).href,
  police: new URL('../assets/sprites/cyclist-police-pedals.webp', import.meta.url).href,
  'psv-male': new URL('../assets/sprites/cyclist-psv-male-pedals.webp', import.meta.url).href,
  'psv-female': new URL('../assets/sprites/cyclist-psv-female-pedals.webp', import.meta.url).href,
  'az-female': new URL('../assets/sprites/cyclist-az-female-pedals.webp', import.meta.url).href,
  fugitive: new URL('../assets/sprites/cyclist-fugitive-pedals.webp', import.meta.url).href,
};
export type CyclistId = keyof typeof pedalUrls;
const pedals = new Map<CyclistId, HTMLImageElement>();
const phases = new Map<CyclistId, PedalClock>();
export function pedalPhase(phase: number, rpm: number, ms: number): number {
  return advanceCycle(phase, rpm, ms);
}
function setCadence(id: CyclistId, value: number, active: boolean): void {
  let clock = phases.get(id);
  if (!clock) { clock = new PedalClock(); phases.set(id, clock); }
  clock.update(value, active, performance.now());
}
export function setPlayerCadence(value: number, active: boolean, moving = active, motionRate=1): void {
  setCadence('player', value, active); setCadence('fugitive', value, active);
  for (const id of Object.keys(pedalUrls) as CyclistId[]) {
    if (id !== 'player' && id !== 'fugitive') setCadence(id, moving ? (id === 'police' || id === 'police-dsi' ? 85 : 90)*motionRate : 0, active);
  }
}
const partsUrls = {
  civilianConvertibleBody: new URL('../assets/sprites/civilian-convertible-red-body.webp', import.meta.url).href,
  civilianConvertibleFront: new URL('../assets/sprites/civilian-convertible-red-wheel-front.webp', import.meta.url).href,
  civilianConvertibleRear: new URL('../assets/sprites/civilian-convertible-red-wheel-rear.webp', import.meta.url).href,
  civilianSedanBody: new URL('../assets/sprites/civilian-sedan-darkblue-body.webp', import.meta.url).href,
  civilianSedanFront: new URL('../assets/sprites/civilian-sedan-darkblue-wheel-front.webp', import.meta.url).href,
  civilianSedanRear: new URL('../assets/sprites/civilian-sedan-darkblue-wheel-rear.webp', import.meta.url).href,
  civilianSuvBody: new URL('../assets/sprites/civilian-suv-white-body.webp', import.meta.url).href,
  civilianSuvFront: new URL('../assets/sprites/civilian-suv-white-wheel-front.webp', import.meta.url).href,
  civilianSuvRear: new URL('../assets/sprites/civilian-suv-white-wheel-rear.webp', import.meta.url).href,
  civilianTaxiBody: new URL('../assets/sprites/civilian-taxi-yellow-body.webp', import.meta.url).href,
  civilianTaxiFront: new URL('../assets/sprites/civilian-taxi-yellow-wheel-front.webp', import.meta.url).href,
  civilianTaxiRear: new URL('../assets/sprites/civilian-taxi-yellow-wheel-rear.webp', import.meta.url).href,
  civilianMusclecarBody: new URL('../assets/sprites/civilian-musclecar-purple-body.webp', import.meta.url).href,
  civilianMusclecarFront: new URL('../assets/sprites/civilian-musclecar-purple-wheel-front.webp', import.meta.url).href,
  civilianMusclecarRear: new URL('../assets/sprites/civilian-musclecar-purple-wheel-rear.webp', import.meta.url).href,
  civilianBody: new URL('../assets/sprites/civilian-sportcar-turquoise-body.webp', import.meta.url).href,
  civilianFront: new URL('../assets/sprites/civilian-sportcar-turquoise-wheel-front.webp', import.meta.url).href,
  civilianRear: new URL('../assets/sprites/civilian-sportcar-turquoise-wheel-rear.webp', import.meta.url).href,
  bearcatBody: new URL('../assets/sprites/police-bearcat-body.webp', import.meta.url).href,
  bearcatFront: new URL('../assets/sprites/police-bearcat-wheel-front.webp', import.meta.url).href,
  bearcatRear: new URL('../assets/sprites/police-bearcat-wheel-rear.webp', import.meta.url).href,
  bearcatLights: new URL('../assets/sprites/police-bearcat-lights.webp', import.meta.url).href,
  carBody: new URL('../assets/sprites/police-car-body.webp', import.meta.url).href,
  front: new URL('../assets/sprites/police-car-wheel-front.webp', import.meta.url).href,
  rear: new URL('../assets/sprites/police-car-wheel-rear.webp', import.meta.url).href,
  heliBody: new URL('../assets/sprites/police-helicopter-body.webp', import.meta.url).href,
  main: new URL('../assets/sprites/police-helicopter-rotor-main.webp', import.meta.url).href,
  tail: new URL('../assets/sprites/police-helicopter-rotor-tail.webp', import.meta.url).href,
};
const parts = new Map<keyof typeof partsUrls, HTMLImageElement>();
function ready(im: HTMLImageElement | undefined): im is HTMLImageElement { return !!im?.complete && !!im.naturalWidth && !!im.naturalHeight; }
// Load a sprite once, only when needed. Retry a failed image after a cooldown,
// rather than sending new requests on every canvas frame while offline.
const retryAfter = new WeakMap<HTMLImageElement, number>();
function imageFor<K extends string>(map: Map<K, HTMLImageElement>, sources: Partial<Record<K, string>>, id: K): HTMLImageElement | undefined {
  const src = sources[id];
  if (!src || typeof Image === 'undefined') return undefined;
  const old = map.get(id);
  if (old && (retryAfter.get(old) ?? Infinity) > Date.now()) return old;
  const im = new Image();
  map.set(id, im);
  im.onerror = () => { retryAfter.set(im, Date.now() + 15000); };
  im.src = src;
  return im;
}
const part = (id: keyof typeof partsUrls) => imageFor(parts, partsUrls, id);
let motion = 0, vehicleSpeed = 0, vehicleLast = 0, rotorTime = 0, vehicleMoving = false, rotorRate=1;
export function setVehicleSpeed(speed: number, active: boolean, motionRate=1): void {
  const now = performance.now();
  motion = active ? (motion + Math.min(250, Math.max(0, now-vehicleLast))*vehicleSpeed/3600/0.65) % (2*Math.PI) : 0;
  if (vehicleMoving) rotorTime += Math.min(250, Math.max(0, now-vehicleLast))/1000*rotorRate;
  vehicleMoving = active && speed > 0; rotorRate=motionRate;
  vehicleSpeed = active && Number.isFinite(speed) ? Math.max(0,speed) : 0; vehicleLast = now;
}
function drawVehicle(g: CanvasRenderingContext2D, id: SpriteId, h: number, wheelAngle: number, lightPhase?: number, independentWheelMotion = false): boolean {
  const angle = independentWheelMotion ? wheelAngle : motion + Math.min(250, Math.max(0, performance.now()-vehicleLast))*vehicleSpeed/3600/0.65;
  const wheel = (im: HTMLImageElement, x: number, y: number, d: number, a: number) => {
    g.save(); g.translate(x,y); g.rotate(a); g.drawImage(im,-d/2,-d/2,d,d); g.restore();
  };
  if (isCivilian(id)) {
    const prefix = id === 'civilianSportcar' ? 'civilian' : id;
    const body = part(`${prefix}Body` as keyof typeof partsUrls);
    const front = part(`${prefix}Front` as keyof typeof partsUrls);
    const rear = part(`${prefix}Rear` as keyof typeof partsUrls);
    if (!ready(body) || !ready(front) || !ready(rear)) return false;
    const v = civilianVehicles[id], k = h / (v.ground - v.top), w = 1536 * k;
    wheel(rear, (v.rearX - 768) * k, (v.axleY - v.ground) * k, v.wheelCanvas * k, wheelAngle);
    wheel(front, (v.frontX - 768) * k, (v.axleY - v.ground) * k, v.wheelCanvas * k, wheelAngle);
    g.drawImage(body, 0, v.top, 1536, v.ground - v.top, -w / 2, -h, w, h);
    return true;
  }
  if (id === 'bearcat') {
    const body=part('bearcatBody'), front=part('bearcatFront'), rear=part('bearcatRear'), lights=part('bearcatLights');
    if (!ready(body)||!ready(front)||!ready(rear)) return false;
    const k=h/606, w=1536*k;
    wheel(rear,(344-768)*k,(671-811)*k,296*k,angle);
    wheel(front,(1198-768)*k,(671-811)*k,296*k,angle);
    g.drawImage(body,0,205,1536,606,-w/2,-h,w,h);
    if (ready(lights) && lightPhase !== undefined) {
      g.save(); g.globalAlpha=.25+.75*(.5+.5*Math.sin(lightPhase*12));
      g.drawImage(lights,0,205,1536,606,-w/2,-h,w,h); g.restore();
    }
    return true;
  }
  if (id === 'car') {
    const body=part('carBody'), front=part('front'), rear=part('rear');
    if (!ready(body)||!ready(front)||!ready(rear)) return false;
    const w=h*2.35, bh=w*555/1520, d=w*.176;
    wheel(rear,-w*.284,-d*.64,d,angle); wheel(front,w*.301,-d*.64,d,angle);
    g.drawImage(body,-w/2,-h,w,bh); return true;
  }
  if (id === 'helicopter') {
    const body=part('heliBody'), main=part('main'), tail=part('tail');
    if (!ready(body)||!ready(main)||!ready(tail)) return false;
    const w=h*1.95, bh=w*620/1444, top=-bh;
    g.drawImage(body,-w/2,top,w,bh);
    const t=rotorTime+(vehicleMoving ? Math.min(250, Math.max(0, performance.now()-vehicleLast))/1000*rotorRate : 0), rotorW=w*1.2*(.45+.55*Math.abs(Math.cos(t*23)));
    g.drawImage(main,w*.125-rotorW/2,top+h*.035,rotorW,h*.09);
    wheel(tail,-w*.436,top+bh*.49,h*.24,t*30); return true;
  }
  return false;
}
// Visual-only loop, independent of the simulation tick. Dispose with the view.
export function spriteLoop(draw: () => void): () => void {
  return animationLoop(draw);
}
const images = new Map<keyof typeof urls, HTMLImageElement>();
// The existing calls to preloadSprites remain valid; only the default pair is
// warmed. All other sprites and vehicle parts are loaded by drawSprite on demand.
export function preloadSprites(): void {
  imageFor(pedals, pedalUrls, 'player');
  imageFor(pedals, pedalUrls, 'maya');
  imageFor(images, urls, 'player');
  imageFor(images, urls, 'opponent');
}
export function drawSprite(g: CanvasRenderingContext2D, id: SpriteId, x: number, bottom: number, height: number, left = false, wheelAngle = 0, appearance?: CyclistId, lightPhase?: number, independentWheelMotion = false): boolean {
  const cyclist = id === 'opponent' ? 'maya' : id as CyclistId;
  const sheet = imageFor(pedals, pedalUrls, appearance ?? cyclist);
  const im = imageFor(images, urls, id as keyof typeof urls) ?? (pedalUrls[cyclist] ? imageFor(images, urls, 'opponent') : undefined);
  g.save(); g.translate(x, bottom); if (left) g.scale(-1, 1);
  if (drawVehicle(g,id,height,wheelAngle,lightPhase,independentWheelMotion)) { g.restore(); return true; }
  if (isCivilian(id) && ready(im)) {
    const v = civilianVehicles[id], width = height * 1536 / (v.ground - v.top);
    g.drawImage(im, 0, v.top, 1536, v.ground - v.top, -width / 2, -height, width, height);
  } else if (id === 'bearcat' && ready(im)) {
    const w=height*1536/606; g.drawImage(im,0,205,1536,606,-w/2,-height,w,height);
  } else if (ready(sheet) && sheet.naturalWidth === 1536 && sheet.naturalHeight === 768) {
    const state = phases.get(cyclist);
    const frame = state ? state.frame(performance.now()) : 0;
    g.drawImage(sheet,(frame%4)*384,Math.floor(frame/4)*384,384,384,-height/2,-height,height,height);
  } else if (ready(im)) {
    const width=height*im.naturalWidth/im.naturalHeight;
    g.drawImage(im,-width/2,-height,width,height);
  } else { g.restore(); return false; }
  g.restore(); return true;
}
