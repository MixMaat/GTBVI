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
};
export type SpriteId = keyof typeof urls;
const pedalUrl = new URL('../assets/sprites/cyclist-player-pedals.webp', import.meta.url).href;
let pedals: HTMLImageElement | undefined;
let phase = 0, rpm = 0, last = 0;
function phaseAt(now: number): number {
  return (phase + Math.max(0, Math.min(250, now - last)) * rpm / 60000) % 1;
}
export function setPlayerCadence(value: number, active: boolean): void {
  const now = performance.now();
  phase = active ? phaseAt(now) : 0;
  last = now;
  rpm = active && Number.isFinite(value) ? Math.max(0, Math.min(250, value)) : 0;
}
// Visual-only loop, independent of the simulation tick. Dispose with the view.
export function spriteLoop(draw: () => void): () => void {
  if (typeof requestAnimationFrame !== 'function') return () => {};
  let handle = 0;
  const tick = () => { draw(); handle = requestAnimationFrame(tick); };
  handle = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(handle);
}
const images = new Map<SpriteId, HTMLImageElement>();
export function preloadSprites(): void {
  if (typeof Image === 'undefined') return;
  if (!pedals) { pedals = new Image(); pedals.src = pedalUrl; }
  for (const id of Object.keys(urls) as SpriteId[]) {
    if (images.has(id)) continue;
    const im = new Image(); images.set(id, im); im.src = urls[id];
  }
}
export function drawSprite(g: CanvasRenderingContext2D, id: SpriteId, x: number, bottom: number, height: number, left = false): boolean {
  preloadSprites();
  const im = images.get(id);
  if (!im?.complete || !im.naturalWidth || !im.naturalHeight) return false;
  const width = height * im.naturalWidth / im.naturalHeight;
  g.save(); g.translate(x, bottom); if (left) g.scale(-1, 1);
  if (id === 'player' && pedals?.complete && pedals.naturalWidth === 1536 && pedals.naturalHeight === 768) {
    const frame = Math.floor(phaseAt(performance.now()) * 8);
    g.drawImage(pedals, (frame % 4) * 384, Math.floor(frame / 4) * 384, 384, 384, -height / 2, -height, height, height);
  } else g.drawImage(im, -width / 2, -height, width, height);
  g.restore();
  return true;
}
