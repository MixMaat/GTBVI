import { wrapOffset } from './scenery-627';
// Shared enclosed stadium scene, adapted from philips-stadion-layout.json. The supplied
// sky is byte-identical to Eindhoven's; the existing three PSV crowds are reused.
const psvUrls = {
  sky: new URL('../assets/scenery/eindhoven-sky.webp', import.meta.url).href,
  roof: new URL('../assets/scenery/philips-stadion-skyline.webp', import.meta.url).href,
  roof2: new URL('../assets/scenery/philips-stadion-skyline.webp', import.meta.url).href,
  stands1: new URL('../assets/scenery/philips-stadion-buildings-01.webp', import.meta.url).href,
  stands2: new URL('../assets/scenery/philips-stadion-buildings-02.webp', import.meta.url).href,
  verge: new URL('../assets/scenery/philips-stadion-sidewalk.webp', import.meta.url).href,
  field: new URL('../assets/scenery/philips-stadion-road.webp', import.meta.url).href,
  crowd1: new URL('../assets/scenery/eindhoven-psv-crowd-01.webp', import.meta.url).href,
  crowd2: new URL('../assets/scenery/eindhoven-psv-crowd-02.webp', import.meta.url).href,
  crowd3: new URL('../assets/scenery/eindhoven-psv-crowd-03.webp', import.meta.url).href,
};
type Asset = keyof typeof psvUrls;
const azUrls: Record<Asset,string> = {
  sky: new URL('../assets/scenery/az-stadion-sky.webp', import.meta.url).href,
  roof: new URL('../assets/scenery/az-stadion-skyline.webp', import.meta.url).href,
  roof2: new URL('../assets/scenery/az-stadion-skyline-02.webp', import.meta.url).href,
  stands1: new URL('../assets/scenery/az-stadion-buildings-01.webp', import.meta.url).href,
  stands2: new URL('../assets/scenery/az-stadion-buildings-02.webp', import.meta.url).href,
  verge: new URL('../assets/scenery/az-stadion-sidewalk.webp', import.meta.url).href,
  field: new URL('../assets/scenery/az-stadion-road.webp', import.meta.url).href,
  crowd1: new URL('../assets/scenery/alkmaar-az-crowd-01.webp', import.meta.url).href,
  crowd2: new URL('../assets/scenery/alkmaar-az-crowd-02.webp', import.meta.url).href,
  crowd3: new URL('../assets/scenery/alkmaar-az-crowd-03.webp', import.meta.url).href,
};
const kuipUrls: Record<Asset,string> = {
  sky: `${import.meta.env.BASE_URL}assets/scenery/de-kuip-sky.webp`,
  roof: `${import.meta.env.BASE_URL}assets/scenery/de-kuip-skyline.webp`,
  roof2: `${import.meta.env.BASE_URL}assets/scenery/de-kuip-skyline.webp`,
  stands1: `${import.meta.env.BASE_URL}assets/scenery/de-kuip-buildings-01.webp`,
  stands2: `${import.meta.env.BASE_URL}assets/scenery/de-kuip-buildings-02.webp`,
  verge: `${import.meta.env.BASE_URL}assets/scenery/de-kuip-sidewalk.webp`,
  field: `${import.meta.env.BASE_URL}assets/scenery/de-kuip-road.webp`,
  crowd1: `${import.meta.env.BASE_URL}assets/scenery/rotterdam-feyenoord-crowd-01.webp`,
  crowd2: `${import.meta.env.BASE_URL}assets/scenery/rotterdam-feyenoord-crowd-02.webp`,
  crowd3: `${import.meta.env.BASE_URL}assets/scenery/rotterdam-feyenoord-crowd-03.webp`,
};
const baseLayers: Asset[] = ['sky','roof','stands1','stands2','verge','field'];
const supporters: Asset[] = ['crowd1','crowd2','crowd3'];
const psvCrops: Partial<Record<Asset, readonly [number,number,number,number]>> = {
  crowd1: [2,4,1596,533], crowd2: [1,3,1598,528], crowd3: [2,3,1597,528],
};
// All three clubs use exactly the same geometry, wheel anchors and parallax.
function stadium(urls: Record<Asset,string>, roofs: Asset[], crops: Partial<Record<Asset, readonly [number,number,number,number]>>, lockStructure=false) {
  const images = new Map<Asset, HTMLImageElement>();
  const requiredLayers = [...baseLayers.filter(id=>!lockStructure || id!=='stands2'),...roofs.filter(id=>id!== 'roof')];
  function load(id: Asset): HTMLImageElement {
    let im = images.get(id);
    if (!im) { im = new Image(); im.src = urls[id]; images.set(id,im); }
    return im;
  }
  function ready(im: HTMLImageElement): boolean { return im.complete && im.naturalWidth > 0 && im.naturalHeight > 0; }
  function preload(crowd=true): void {
    if (typeof Image !== 'undefined') (crowd?[...requiredLayers,...supporters]:requiredLayers).forEach(load);
  }
  // Same signed-offset convention as drawScenery: negative travel moves scenery
  // right, opposite left-facing Sprint 8 riders; positive travel
  // moves scenery left for the right-facing Eigen Route rider. No wheel changes.
  function draw(g: CanvasRenderingContext2D,w:number,h:number,top:number,bottom:number,offset:number,crowd=false): boolean {
    if (typeof Image === 'undefined' || ![w,h,top,bottom].every(Number.isFinite) || !(w>0 && top>0 && bottom>top && h>=bottom)) return false;
    const required = (crowd ? [...requiredLayers,...supporters] : requiredLayers).map(load);
    const d = Number.isFinite(offset) ? offset : 0;
    g.save();g.beginPath();g.rect(0,0,w,h);g.clip();
    g.fillStyle='#100b1b';g.fillRect(0,0,w,h);
    if (!required.every(ready)) {
      // Never show asphalt or a Vice City crowd while the stadium is loading.
      g.fillStyle='#101c38';g.fillRect(0,0,w,top*.91);
      g.fillStyle='#174c24';g.fillRect(0,top*.91,w,bottom-top*.91);
      g.fillStyle='#e3eddb';g.fillRect(0,top*.988,w,Math.max(1,top*.004));
      g.restore();return true;
    }
    const source = (id:Asset) => {const im=load(id);return crops[id]??[0,0,im.naturalWidth,im.naturalHeight] as const;};
    const nativeWidth = (id:Asset,height:number) => {const [,,sw,sh]=source(id);return height*sw/sh;};
    const paint = (id:Asset,x:number,y:number,dw:number,dh:number) => {const [sx,sy,sw,sh]=source(id);g.drawImage(load(id),sx,sy,sw,sh,x,y,dw,dh);};
    const strip = (ids:readonly Asset[],y:number,height:number,speed:number,fixedWidth?:number) => {
      const widths=ids.map(id=>fixedWidth??nativeWidth(id,height));
      const period=widths.reduce((sum,v)=>sum+v,0);
      for(let x=-wrapOffset(d*speed,period);x<w;) {
        ids.forEach((id,i)=>{const dw=widths[i]!;if(x+dw+.5>0 && x<w)paint(id,x,y,dw+.5,height);x+=dw;});
      }
    };
    const fieldWidth=(bottom-top)*1600/533;
    paint('sky',0,0,w,top*.27);
    // The De Kuip roof and lower tier are crops of one architectural panorama.
    // Share exactly the same tile width, phase and speed to prevent relative drift.
    // The other stadiums keep their existing art-specific parallax.
    if (lockStructure) {
      const structureWidth = nativeWidth('roof',top*.65);
      strip(roofs,top*.02,top*.65,.72,structureWidth);
      strip(['stands1'],top*.63,top*.28,.72,structureWidth);
    } else {
      strip(roofs,top*.02,top*.65,.72);
      strip(['stands1','stands2'],top*.63,top*.28,.75);
    }
    strip(['verge'],top*.91,top*.09,.86,fieldWidth);
    strip(['field'],top,bottom-top,1,fieldWidth);
    // Place the existing fenced supporters on the far edge of the grass.
    // Their feet are 28% into the field depth, behind even the far Sprint 8
    // multiplayer rider (38%). Preserve aspect ratio; no sprite stretching.
    // The crowd moves slightly faster than the stands, but slower than the grass.
    // Enlarge by 50% from beta.52 without moving the feet or fence base.
    const crowdHeight=top*.42;
    const crowdBottom=top+(bottom-top)*.28;
    if (crowd) strip(supporters,crowdBottom-crowdHeight,crowdHeight,.86);
    g.restore();return true;
  }
  return {preload,draw};
}

const psv = stadium(psvUrls,['roof'],psvCrops);
const az = stadium(azUrls,['roof','roof2'],{});
const kuip = stadium(kuipUrls,['roof'],{},true);
export const preloadPhilipsStadion = psv.preload;
export const drawPhilipsStadion = psv.draw;
export const preloadAzStadion = az.preload;
export const drawAzStadion = az.draw;
export const preloadDeKuip = kuip.preload;
export const drawDeKuip = kuip.draw;
