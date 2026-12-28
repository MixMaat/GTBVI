import { wrapOffset } from './scenery-627';

// Supplied Eindhoven layers. Transparent margins are cropped at draw time only;
// the original WebP files remain untouched. Geometry is independent of gameplay.
const urls = {
  sky: new URL('../assets/scenery/eindhoven-sky.webp', import.meta.url).href,
  skyline: new URL('../assets/scenery/eindhoven-skyline.webp', import.meta.url).href,
  buildings1: new URL('../assets/scenery/eindhoven-buildings-01.webp', import.meta.url).href,
  buildings2: new URL('../assets/scenery/eindhoven-buildings-02.webp', import.meta.url).href,
  tree: new URL('../assets/scenery/eindhoven-tree-01.webp', import.meta.url).href,
  light: new URL('../assets/scenery/eindhoven-streetlight-01.webp', import.meta.url).href,
  bench: new URL('../assets/scenery/eindhoven-bench-01.webp', import.meta.url).href,
  fence: new URL('../assets/scenery/eindhoven-fence-01.webp', import.meta.url).href,
  rack: new URL('../assets/scenery/eindhoven-bike-rack-01.webp', import.meta.url).href,
  sidewalk: new URL('../assets/scenery/eindhoven-sidewalk.webp', import.meta.url).href,
  road: new URL('../assets/scenery/eindhoven-road.webp', import.meta.url).href,
  crowd1: new URL('../assets/scenery/eindhoven-psv-crowd-01.webp', import.meta.url).href,
  crowd2: new URL('../assets/scenery/eindhoven-psv-crowd-02.webp', import.meta.url).href,
  crowd3: new URL('../assets/scenery/eindhoven-psv-crowd-03.webp', import.meta.url).href,
};
type Asset = keyof typeof urls;
// [x, y, width, height] in source pixels (full-width for repeating strips).
const crops: Partial<Record<Asset, readonly [number, number, number, number]>> = {
  skyline: [0,204,1600,240], buildings1: [0,99,1600,417], buildings2: [0,158,1600,347],
  tree: [7,8,423,525], light: [8,7,197,615], bench: [8,7,383,207],
  fence: [7,7,377,225], rack: [8,8,358,194],
  crowd1: [2,4,1596,533], crowd2: [1,3,1598,528], crowd3: [2,3,1597,528],
};
const images = new Map<Asset, HTMLImageElement>();
const street: Asset[] = ['sky','skyline','buildings1','buildings2','tree','light','bench','fence','rack','sidewalk','road'];
const supporters: Asset[] = ['crowd1','crowd2','crowd3'];
function load(id: Asset): HTMLImageElement {
  let im = images.get(id);
  if (!im) { im = new Image(); im.src = urls[id]; images.set(id,im); }
  return im;
}
export function drawEindhoven(g: CanvasRenderingContext2D,w:number,h:number,top:number,bottom:number,offset:number,crowd=false): boolean {
  if (typeof Image === 'undefined' || !(w>0 && top>0 && bottom>top && h>=bottom)) return false;
  // Start all required downloads before checking readiness, so a partially loaded
  // scene cannot jump in geometry or mix Vice City supporters with PSV supporters.
  const required = (crowd ? [...street,...supporters] : street).map(load);
  if (!required.every(im=>im.complete && im.naturalWidth>0 && im.naturalHeight>0)) return false;
  const d = Number.isFinite(offset) ? offset : 0;
  const source = (id:Asset) => {const im=load(id);return crops[id]??[0,0,im.naturalWidth,im.naturalHeight] as const;};
  const width = (id:Asset,height:number) => {const [, ,sw,sh]=source(id);return height*sw/sh;};
  const paint = (id:Asset,x:number,y:number,dw:number,dh:number) => {const [sx,sy,sw,sh]=source(id);g.drawImage(load(id),sx,sy,sw,sh,x,y,dw,dh);};
  const strip = (ids:readonly Asset[],base:number,height:number,speed:number,scaleX=1) => {
    const widths=ids.map(id=>width(id,height)*scaleX);
    const period=widths.reduce((sum,v)=>sum+v,0);
    for(let x=-wrapOffset(d*speed,period);x<w;) {
      ids.forEach((id,i)=>{const dw=widths[i]!;if(x+dw>0 && x<w)paint(id,x,base-height,dw+.5,height);x+=dw;});
    }
  };
  const props = (ids:readonly Asset[],base:number,heights:readonly number[],spacing:number,speed:number) => {
    const travel=d*speed, first=Math.floor(travel/spacing)-2;
    for(let i=first;i<first+Math.ceil(w/spacing)+5;i++) {
      const idx=((i%ids.length)+ids.length)%ids.length,id=ids[idx]!,height=heights[idx]!,dw=width(id,height);
      paint(id,i*spacing-travel+spacing*.5-dw/2,base-height,dw,height);
    }
  };
  const pavement = Math.min(top*.20,h*.075);
  const curb=top-pavement;
  g.save();g.beginPath();g.rect(0,0,w,h);g.clip();
  g.fillStyle='#10091b';g.fillRect(0,0,w,h);
  paint('sky',0,0,w,top);
  strip(['skyline'],top*.75,top*.43,.12);
  strip(['buildings1','buildings2'],curb+h*.012,top*.57,.32);
  // The footway and curb are fixed to the road; the distant city moves more slowly.
  strip(['sidewalk'],top,pavement,1,3);
  props(['tree','light','tree','light'],curb+h*.018,[top*.60,top*.70,top*.48,top*.70],top*.90,.72);
  if (crowd) {
    strip(supporters,top-h*.012,top*.40,1);
  } else {
    props(['bench','fence','rack','fence'],top-h*.014,[top*.13,top*.19,top*.15,top*.19],top*1.12,1);
  }
  strip(['road'],bottom,bottom-top,1);
  g.restore();return true;
}
