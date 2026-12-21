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
let images: HTMLImageElement[] | undefined;
export function drawScenery(g: CanvasRenderingContext2D, w: number, h: number, roadTop: number, roadBottom: number, offset: number, crowd = false): boolean {
  if (typeof Image === 'undefined') return false;
  images ??= urls.map(url => { const im = new Image(); im.src = url; return im; });
  const ims = images;
  if (!ims.every(im => im.complete && im.naturalWidth && im.naturalHeight)) return false;
  const d = Number.isFinite(offset) ? offset : 0;
  // Repeating strips use their native aspect ratio and a common bottom anchor.
  const strip = (ids: number[], bottom: number, height: number, speed: number) => {
    const widths = ids.map(id => height * ims[id]!.naturalWidth / ims[id]!.naturalHeight);
    const total = widths.reduce((a,b) => a+b,0);
    let x = ((d * speed % total) + total) % total - total;
    while (x < w) {
      ids.forEach((id,i) => { const width = widths[i]!; g.drawImage(ims[id]!, x, bottom-height, width+0.5, height); x += width; });
    }
  };
  g.save();
  g.beginPath(); g.rect(0,0,w,h); g.clip();
  g.drawImage(ims[0]!,0,0,w,roadTop);
  strip([1],roadTop,roadTop*.72,.12);
  strip([2,3],roadTop,roadTop*.83,.32);
  strip([6,9,7,10,8],roadTop,roadTop*.68,.55);
  if (crowd) strip([11,12,13],roadTop,roadTop*.37,.8);
  strip([4],roadTop+ h*.025,h*.075,1);
  strip([5],roadBottom,roadBottom-roadTop,1);
  g.fillStyle='#10091b'; g.fillRect(0,roadBottom,w,h-roadBottom);
  g.restore();
  return true;
}
