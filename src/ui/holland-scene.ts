import layout from '../assets/scenery/holland-layout.json';
import { wrapOffset } from './scenery-627';

// Artwork is visual only. Signed offsets follow the common scenery contract.
const urls = import.meta.glob('../assets/scenery/holland-*.webp', { eager:true, query:'?url', import:'default' }) as Record<string,string>;
const images = new Map<string,HTMLImageElement>();
const spectators = [
  new URL('../assets/scenery/crowd-01.webp',import.meta.url).href,
  new URL('../assets/scenery/crowd-02.webp',import.meta.url).href,
  new URL('../assets/scenery/crowd-03.webp',import.meta.url).href,
];
const crowdImages = new Map<string,HTMLImageElement>();
function crowdImage(url:string):HTMLImageElement {
  let im=crowdImages.get(url);if(!im){im=new Image();im.src=url;crowdImages.set(url,im);}return im;
}
const sky='holland-sky.webp', verge='holland-sidewalk.webp', road='holland-road.webp';
const horizons=layout.layers[1]!.files!, landscapes=layout.layers[2]!.files!;
const required=[sky,verge,road,...horizons,...landscapes];
function load(file:string):HTMLImageElement {
  let im=images.get(file);
  if(!im){im=new Image();im.src=urls[`../assets/scenery/${file}`]!;images.set(file,im);}
  return im;
}
function ready(im:HTMLImageElement):boolean {return im.complete&&im.naturalWidth>0&&im.naturalHeight>0;}
export function preloadHolland():void {if(typeof Image!=='undefined') [...required,...layout.objects.map(o=>o.file)].forEach(load);}
export function drawHolland(g:CanvasRenderingContext2D,w:number,h:number,top:number,bottom:number,offset:number,crowd=false):boolean {
  if(typeof Image==='undefined'||![w,h,top,bottom].every(Number.isFinite)||!(w>0&&top>0&&bottom>top&&h>=bottom))return false;
  preloadHolland(); const d=Number.isFinite(offset)?offset:0;
  g.save();g.beginPath();g.rect(0,0,w,h);g.clip();g.fillStyle='#160f28';g.fillRect(0,0,w,h);
  if(!required.every(f=>ready(load(f)))){
    g.fillStyle='#516a40';g.fillRect(0,top*.65,w,top*.35);g.fillStyle='#302b37';g.fillRect(0,top,w,bottom-top);g.restore();return true;
  }
  g.drawImage(load(sky),0,0,w,top);
  const strip=(files:string[],y:number,height:number,speed:number,width=height*1600/533)=>{
    const period=width*files.length;
    for(let x=-wrapOffset(d*speed,period);x<w;)for(const file of files){if(x+width+.5>0&&x<w)g.drawImage(load(file),x,y,width+.5,height);x+=width;}
  };
  strip(horizons,top*.02,top*.80,.14);
  strip(landscapes,top*.27,top*.73,.32);
  // Deterministic scenery variation, stable in either direction and across frames.
  const scale=top/558;
  const objects=layout.objects;
  const props=(pool:typeof objects,spacing:number,ground:number,speed:number)=>{
    const step=spacing*scale,travel=d*speed,first=Math.floor(travel/step)-2;
    for(let i=first;i<=first+Math.ceil(w/step)+4;i++){
      const idx=((i%pool.length)+pool.length)%pool.length,o=pool[idx]!;
      const im=load(o.file);if(!ready(im))continue;
      const height=o.displayHeightAtReference*scale,width=height*o.width/o.height;
      const jitter=Math.sin(i*12.9898)*step*.19;
      const x=i*step-travel+step*.5+jitter-width*o.groundAnchorX/o.width;
      const y=ground+Math.sin(i*7.31)*top*.012-height*o.groundAnchorY/o.height;
      g.drawImage(im,x,y,width,height);
    }
  };
  const animals=objects.filter(o=>/-(cow|horse|sheep)-/.test(o.file));
  const buildings=objects.filter(o=>/-(windmill|wind-turbine|farm|barn|willow|tree)-/.test(o.file));
  props(buildings,850,top*.83,.45);
  props(animals,235,top*.94,.52);
  // Small gates and fences at the meadow edge; no bridge across the roadway.
  props(objects.filter(o=>/-(fence|gate)-/.test(o.file)),1100,top*.965,.65);
  const roadWidth=(bottom-top)*1600/533;
  strip([verge],top*.94,top*.06,.80,roadWidth);
  if(crowd){
    const group=spectators.map(crowdImage);
    if(group.every(ready)){
      const height=top*.30,widths=group.map(im=>height*im.naturalWidth/im.naturalHeight);
      const period=widths.reduce((sum,width)=>sum+width,0);
      for(let x=-wrapOffset(d*.80,period);x<w;)group.forEach((im,i)=>{
        const width=widths[i]!;if(x+width>0&&x<w)g.drawImage(im,x,top*.98-height,width+.5,height);x+=width;
      });
    }
  }
  strip([road],top,bottom-top,1,roadWidth);
  g.restore();return true;
}
