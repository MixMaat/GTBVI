// Side-view sprites. Coordinates refer to the centre of the bottom edge.
const urls = {
  adrenaline: new URL('../assets/sprites/powerup-adrenaline.webp', import.meta.url).href,
  smoke: new URL('../assets/sprites/powerup-smoke.webp', import.meta.url).href,
  siren: new URL('../assets/sprites/powerup-siren.webp', import.meta.url).href,
  roadblock: new URL('../assets/sprites/powerup-roadblock.webp', import.meta.url).href,

  helicopter: new URL('../assets/sprites/police-helicopter.webp', import.meta.url).href,
  player: new URL('../assets/sprites/cyclist-player.webp', import.meta.url).href,
  opponent: new URL('../assets/sprites/cyclist-opponent.webp', import.meta.url).href,
  fugitive: new URL('../assets/sprites/cyclist-fugitive.webp', import.meta.url).href,
  police: new URL('../assets/sprites/cyclist-police.webp', import.meta.url).href,
  car: new URL('../assets/sprites/police-car.webp', import.meta.url).href,

  // Tijdelijke openingsscène Vluchten: losse, transparante lagen.
  escapeShop: new URL('../assets/scenery/escape-shop-building.webp', import.meta.url).href,
  escapeLoot: new URL('../assets/scenery/escape-shop-loot.webp', import.meta.url).href,
  escapeWoman: new URL('../assets/scenery/escape-shop-woman.webp', import.meta.url).href,
  escapeShopkeeper: new URL('../assets/scenery/escape-shop-shopkeeper.webp', import.meta.url).href,
  escapeWitness: new URL('../assets/scenery/escape-shop-witness.webp', import.meta.url).href,
  escapeCaller: new URL('../assets/scenery/escape-shop-caller.webp', import.meta.url).href,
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
  police: new URL('../assets/sprites/cyclist-police-pedals.webp', import.meta.url).href,
  fugitive: new URL('../assets/sprites/cyclist-fugitive-pedals.webp', import.meta.url).href,
 };
export type CyclistId = keyof typeof pedalUrls;
const pedals = new Map<CyclistId, HTMLImageElement>();
const phases = new Map<CyclistId, { phase: number; rpm: number; last: number }>();
export function pedalPhase(phase: number, rpm: number, ms: number): number {
  return (phase + Math.max(0, Math.min(250, ms)) * Math.max(0, Math.min(250, Number.isFinite(rpm) ? rpm : 0)) / 60000) % 1;
}
function setCadence(id: CyclistId, value: number, active: boolean): void {
  const now = performance.now();
  const old = phases.get(id);
  phases.set(id, { phase: active && old ? pedalPhase(old.phase, old.rpm, now-old.last) : 0, rpm: active ? value : 0, last: now });
}
export function setPlayerCadence(value: number, active: boolean, moving = active): void {
  setCadence('player', value, active); setCadence('fugitive', value, active);
  for (const id of Object.keys(pedalUrls) as CyclistId[]) {
    if (id !== 'player' && id !== 'fugitive') setCadence(id, moving ? (id === 'police' ? 85 : 90) : 0, active);
  }
}
const partsUrls = {
  carBody: new URL('../assets/sprites/police-car-body.webp', import.meta.url).href,
  front: new URL('../assets/sprites/police-car-wheel-front.webp', import.meta.url).href,
  rear: new URL('../assets/sprites/police-car-wheel-rear.webp', import.meta.url).href,
  heliBody: new URL('../assets/sprites/police-helicopter-body.webp', import.meta.url).href,
  main: new URL('../assets/sprites/police-helicopter-rotor-main.webp', import.meta.url).href,
  tail: new URL('../assets/sprites/police-helicopter-rotor-tail.webp', import.meta.url).href,
 };
const parts = new Map<keyof typeof partsUrls, HTMLImageElement>();
function ready(im: HTMLImageElement | undefined): im is HTMLImageElement { return !!im?.complete && !!im.naturalWidth && !!im.naturalHeight; }
let motion = 0, vehicleSpeed = 0, vehicleLast = 0;
export function setVehicleSpeed(speed: number, active: boolean): void {
  const now = performance.now();
  motion = active ? (motion + Math.min(250, Math.max(0, now-vehicleLast))*vehicleSpeed/3600/0.65) % (2*Math.PI) : 0;
  vehicleSpeed = active && Number.isFinite(speed) ? Math.max(0,speed) : 0; vehicleLast = now;
}
function drawVehicle(g: CanvasRenderingContext2D, id: SpriteId, h: number): boolean {
  const angle = motion + Math.min(250, Math.max(0, performance.now()-vehicleLast))*vehicleSpeed/3600/0.65;
  const wheel = (im: HTMLImageElement, x: number, y: number, d: number, a: number) => {
    g.save(); g.translate(x,y); g.rotate(a); g.drawImage(im,-d/2,-d/2,d,d); g.restore();
  };
  if (id === 'car') {
    const body=parts.get('carBody'), front=parts.get('front'), rear=parts.get('rear');
    if (!ready(body)||!ready(front)||!ready(rear)) return false;
    const w=h*2.35, bh=w*555/1520, d=w*.176;
    wheel(rear,-w*.284,-d/2,d,angle); wheel(front,w*.301,-d/2,d,angle);
    g.drawImage(body,-w/2,-h,w,bh); return true;
  }
  if (id === 'helicopter') {
    const body=parts.get('heliBody'), main=parts.get('main'), tail=parts.get('tail');
    if (!ready(body)||!ready(main)||!ready(tail)) return false;
    const w=h*1.95, bh=w*620/1444, top=-bh;
    g.drawImage(body,-w/2,top,w,bh);
    const t=performance.now()/1000, rotorW=w*1.2*(.45+.55*Math.abs(Math.cos(t*23)));
    g.drawImage(main,w*.125-rotorW/2,top+h*.035,rotorW,h*.09);
    wheel(tail,-w*.436,top+bh*.49,h*.24,t*30); return true;
  }
  return false;
}
// Visual-only loop, independent of the simulation tick. Dispose with the view.
export function spriteLoop(draw: () => void): () => void {
  if (typeof requestAnimationFrame !== 'function') return () => {};
  let handle = 0;
  const tick = () => { draw(); handle = requestAnimationFrame(tick); };
  handle = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(handle);
}
const images = new Map<keyof typeof urls, HTMLImageElement>();
export function preloadSprites(): void {
  if (typeof Image === 'undefined') return;
  for (const id of Object.keys(pedalUrls) as CyclistId[]) {
    if (!pedals.has(id)) { const im = new Image(); pedals.set(id, im); im.src = pedalUrls[id]; }
  }
  for (const id of Object.keys(partsUrls) as (keyof typeof partsUrls)[]) {
    if (!parts.has(id)) { const im = new Image(); parts.set(id, im); im.src = partsUrls[id]; }
  }
  for (const id of Object.keys(urls) as (keyof typeof urls)[]) {
    if (images.has(id)) continue;
    const im = new Image(); images.set(id, im); im.src = urls[id];
  }
}
export function drawSprite(g: CanvasRenderingContext2D, id: SpriteId, x: number, bottom: number, height: number, left = false): boolean {
  preloadSprites();
  const cyclist = id === 'opponent' ? 'maya' : id as CyclistId;
  const sheet = pedals.get(cyclist);
  const im = images.get(id as keyof typeof urls) ?? (pedalUrls[cyclist] ? images.get('opponent') : undefined);
  g.save(); g.translate(x, bottom); if (left) g.scale(-1, 1);
  if (drawVehicle(g,id,height)) { g.restore(); return true; }
  if (ready(sheet) && sheet.naturalWidth === 1536 && sheet.naturalHeight === 768) {
    const state = phases.get(cyclist);
    const frame = state ? Math.floor(pedalPhase(state.phase,state.rpm,performance.now()-state.last)*8) : 0;
    g.drawImage(sheet,(frame%4)*384,Math.floor(frame/4)*384,384,384,-height/2,-height,height,height);
  } else if (ready(im)) {
    const width=height*im.naturalWidth/im.naturalHeight;
    g.drawImage(im,-width/2,-height,width,height);
  } else { g.restore(); return false; }
  g.restore(); return true;
}
