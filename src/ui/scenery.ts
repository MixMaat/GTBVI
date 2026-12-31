import { drawEurope } from './europe-scene';
import { drawAlkmaar } from './alkmaar-scene';
import { drawHolland } from './holland-scene';
import { drawAzStadion, drawPhilipsStadion, drawDeKuip } from './philips-stadion-scene';
import { drawRotterdam } from './rotterdam-scene';
import { drawEindhoven } from './eindhoven-scene';
import { drawModularScenery, type SceneryChoice } from './scenery-627';
import { streetBuildings, streetProps, prepareStreetTiles, type StreetTile } from './scenery-variation';
// Shared visual-only parallax scene. Classic rendering remains available until all layers load.
const urls = [
  new URL('../assets/scenery/vice-city-sky.webp', import.meta.url).href,
  new URL('../assets/scenery/vice-city-skyline.webp', import.meta.url).href,
  new URL('../assets/scenery/vice-city-buildings-01.webp', import.meta.url).href,
  new URL('../assets/scenery/vice-city-buildings-02.webp', import.meta.url).href,
  new URL('../assets/scenery/vice-city-sidewalk.webp', import.meta.url).href,
  new URL('../assets/scenery/vice-city-road.webp', import.meta.url).href,
  new URL('../assets/scenery/palm-tree-01.webp', import.meta.url).href,
  new URL('../assets/scenery/palm-tree-02.webp', import.meta.url).href,
  new URL('../assets/scenery/palm-tree-03.webp', import.meta.url).href,
  new URL('../assets/scenery/streetlight-01.webp', import.meta.url).href,
  new URL('../assets/scenery/streetlight-02.webp', import.meta.url).href,
  new URL('../assets/scenery/crowd-01.webp', import.meta.url).href,
  new URL('../assets/scenery/crowd-02.webp', import.meta.url).href,
  new URL('../assets/scenery/crowd-03.webp', import.meta.url).href,
];
const preparedLayers = new Map<readonly StreetTile[], { height: number; place: ReturnType<typeof prepareStreetTiles> }>();
let images: HTMLImageElement[] | undefined;
export function preloadScenery(): void {
  if (typeof Image === 'undefined' || images) return;
  images = urls.map(url => {
    const im = new Image();
    im.onerror = () => console.warn('[GTBVI] Scenery asset failed:', url);
    im.src = url;
    return im;
  });
}
export function drawScenery(g: CanvasRenderingContext2D, w: number, h: number, roadTop: number, roadBottom: number, offset: number, crowd = false, environment: SceneryChoice = 'vice-city'): boolean {
  if (typeof Image === 'undefined') return false;
  // Only Sprint 8 callers request spectators; all other games use the quiet scene.
  if (environment === 'rotterdam') return drawRotterdam(g,w,h,roadTop,roadBottom,offset,crowd);
  if (environment === 'de-kuip') return drawDeKuip(g,w,h,roadTop,roadBottom,offset,crowd);
  if (environment === 'italy' || environment === 'france' || environment === 'colosseum' || environment === 'roubaix') return drawEurope(g,w,h,roadTop,roadBottom,offset,crowd,environment);
  if (environment === 'alkmaar') return drawAlkmaar(g,w,h,roadTop,roadBottom,offset,crowd);
  if (environment === 'holland') return drawHolland(g,w,h,roadTop,roadBottom,offset,crowd);
  if (environment === 'az-stadion') return drawAzStadion(g,w,h,roadTop,roadBottom,offset,crowd);
  if (environment === 'philips-stadion') return drawPhilipsStadion(g,w,h,roadTop,roadBottom,offset,crowd);
  if (environment === 'eindhoven') return drawEindhoven(g,w,h,roadTop,roadBottom,offset,crowd);
  preloadScenery();
  const ims = images!;
  const ready = (id: number) => Boolean(ims[id]?.complete && ims[id]?.naturalWidth && ims[id]?.naturalHeight);
  const d = Number.isFinite(offset) ? offset : 0;
  // Repeating strips use their native aspect ratio and a common bottom anchor.
  const strip = (ids: number[], bottom: number, height: number, speed: number) => {
    ids = ids.filter(ready);
    if (!ids.length || height <= 0) return;
    const widths = ids.map(id => height * ims[id]!.naturalWidth / ims[id]!.naturalHeight);
    const total = widths.reduce((a,b) => a+b,0);
    let x = -(((d * speed % total) + total) % total);
    while (x < w) {
      ids.forEach((id,i) => { const width = widths[i]!; if (x + width + .5 > 0 && x < w) g.drawImage(ims[id]!, x, bottom-height, width+0.5, height); x += width; });
    }
  };
  if (drawModularScenery(g,w,h,roadTop,roadBottom,offset,environment)) {
    if (crowd) strip([11,12,13],roadTop-h*.012,roadTop*.37,.8);
    return true;
  }
  if (!ims.some((_, id) => ready(id))) return false;
  // Only Vluchten uses the varied street; Sprint 8 retains its approved strips.
  // Wait for every asset of a varied layer before using its fixed geometry.
  const variedStrip = (plan: readonly StreetTile[], ids: number[], bottom: number, height: number, speed: number) => {
    if (!ids.every(ready)) { strip(ids, bottom, height, speed); return; }
    let layer = preparedLayers.get(plan);
    if (!layer || layer.height !== height) {
      layer = { height, place: prepareStreetTiles(plan, id => height * ims[id]!.naturalWidth / ims[id]!.naturalHeight, height) };
      preparedLayers.set(plan, layer);
    }
    for (const tile of layer.place(d * speed, w)) {
      g.drawImage(ims[tile.id]!, tile.x, bottom-height, tile.width+.5, height);
    }
  };
  g.save();
  g.beginPath(); g.rect(0,0,w,h); g.clip();
  g.fillStyle = '#241034'; g.fillRect(0,0,w,h);
  if (ready(0)) g.drawImage(ims[0]!,0,0,w,roadTop);
  g.fillStyle = '#21182e'; g.fillRect(0,roadTop,w,roadBottom-roadTop);
  strip([1],roadTop,roadTop*.72,.12);
  if (crowd) {
    strip([2,3],roadTop,roadTop*.83,.32);
    strip([6,9,7,10,8],roadTop,roadTop*.68,.55);
  } else {
    variedStrip(streetBuildings,[2,3],roadTop,roadTop*.83,.32);
    variedStrip(streetProps,[6,9,7,10,8],roadTop,roadTop*.68,.55);
  }
  if (crowd) strip([11,12,13],roadTop,roadTop*.37,.8);
  strip([4],roadTop+ h*.025,h*.075,1);
  strip([5],roadBottom,roadBottom-roadTop,1);
  g.fillStyle='#10091b'; g.fillRect(0,roadBottom,w,h-roadBottom);
  g.restore();
  return true;
}
