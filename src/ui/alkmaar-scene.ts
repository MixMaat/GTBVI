import layout from '../assets/scenery/alkmaar-layout.json';
import { wrapOffset } from './scenery-627';

// Fixed left-to-right sequence. Signed camera travel selects the direction;
// do not reverse the artwork or shuffle transition tiles at runtime.
const city = layout.routeVariants.city.files;
const fields = layout.routeVariants.fields.files[0]!;
export const alkmaarSequence = [
  ...city, layout.routeVariants.transitionCityToFields, fields, fields,
  layout.routeVariants.transitionFieldsToCity,
] as const;
const sky = 'alkmaar-sky.webp', skyline = 'alkmaar-skyline.webp';
const sidewalk = 'alkmaar-sidewalk.webp', road = 'alkmaar-road.webp';
const supporters = ['alkmaar-az-crowd-01.webp','alkmaar-az-crowd-02.webp','alkmaar-az-crowd-03.webp'] as const;
const required = [...new Set([sky, skyline, sidewalk, road, ...alkmaarSequence])];
const urls = import.meta.glob('../assets/scenery/alkmaar-*.webp', { eager:true, query:'?url', import:'default' }) as Record<string,string>;
const images = new Map<string, HTMLImageElement>();
function load(file:string):HTMLImageElement {
  let im=images.get(file);
  if(!im){im=new Image();im.src=urls[`../assets/scenery/${file}`]!;images.set(file,im);}
  return im;
}
function ready(im:HTMLImageElement):boolean {return im.complete&&im.naturalWidth>0&&im.naturalHeight>0;}
// Place market objects only on their matching tile. They share the mid-layer
// motion so they cannot drift onto the stadium or across a field transition.
// The bridge is already depicted in buildings-02; do not place a loose bridge on the road.
const placements: Record<string, readonly (readonly [string,number])[]> = {
  'alkmaar-buildings-01.webp': [['alkmaar-cheese-carriers-01.webp',.30],['alkmaar-cheese-wheels-01.webp',.43],['alkmaar-cheese-stall-01.webp',.65],['alkmaar-cheese-carriers-02.webp',.83]],
  'alkmaar-buildings-02.webp': [['alkmaar-streetlight-01.webp',.19],['alkmaar-tulip-bed-01.webp',.77]],
  'alkmaar-buildings-03.webp': [['alkmaar-grain-stall-01.webp',.54],['alkmaar-streetlight-01.webp',.83]],
  'alkmaar-buildings-04.webp': [['alkmaar-streetlight-01.webp',.15],['alkmaar-tulip-bed-01.webp',.82]],
};
const objects = new Map(layout.objects.map(o=>[o.file,o]));
export function preloadAlkmaar():void {
  if(typeof Image!=='undefined') [...required,...supporters,...new Set(Object.values(placements).flatMap(p=>p.map(([file])=>file)))].forEach(load);
}
export function drawAlkmaar(g:CanvasRenderingContext2D,w:number,h:number,top:number,bottom:number,offset:number,crowd=false):boolean {
  if(typeof Image==='undefined'||![w,h,top,bottom].every(Number.isFinite)||!(w>0&&top>0&&bottom>top&&h>=bottom))return false;
  preloadAlkmaar(); const d=Number.isFinite(offset)?offset:0;
  g.save();g.beginPath();g.rect(0,0,w,h);g.clip();g.fillStyle='#160f28';g.fillRect(0,0,w,h);
  if(!(crowd?[...required,...supporters]:required).every(f=>ready(load(f)))){
    g.fillStyle='#302b37';g.fillRect(0,top,w,bottom-top);g.restore();return true;
  }
  g.drawImage(load(sky),0,0,w,top);
  const strip=(files:readonly string[],y:number,height:number,speed:number,width=height*1600/533)=>{
    const period=width*files.length;
    for(let x=-wrapOffset(d*speed,period);x<w;)for(const file of files){
      if(x+width+.5>0&&x<w)g.drawImage(load(file),x,y,width+.5,height);x+=width;
    }
  };
  strip([skyline],top*.02,top*.80,.14);
  const midHeight=top*.92,midWidth=midHeight*1600/533,period=midWidth*alkmaarSequence.length;
  const visible:{file:string;x:number}[]=[];
  for(let x=-wrapOffset(d*.32,period);x<w;)for(const file of alkmaarSequence){
    if(x+midWidth+.5>0&&x<w){g.drawImage(load(file),x,top*.04,midWidth+.5,midHeight);visible.push({file,x});}
    x+=midWidth;
  }
  const roadWidth=(bottom-top)*1600/533;
  const sidewalkTop=top*.94;
  // Market props belong to the slower building layer. Put their ground anchors
  // at the far edge of the sidewalk, not on its faster moving surface.
  for(const {file,x} of visible)for(const [name,fraction] of placements[file]??[]){
    const o=objects.get(name),im=load(name);if(!o||!ready(im))continue;
    const height=o.displayHeightAtReference*top/layout.referenceViewport.roadTop,width=height*o.width/o.height;
    g.drawImage(im,x+midWidth*fraction-width*o.groundAnchorX/o.width,sidewalkTop-height*o.groundAnchorY/o.height,width,height);
  }
  // Paint the sidewalk over any remaining subpixel alpha below the ground anchor.
  strip([sidewalk],sidewalkTop,top*.06,.80,roadWidth);
  // AZ supporters are a Sprint 8-only foreground layer.
  // Shared canvas keeps feet aligned on the far edge of the road.
  // Keep the market architecture visible above the foreground crowd.
  const crowdHeight=top*.30;
  if(crowd) strip(supporters,top*.98-crowdHeight,crowdHeight,.80);
  strip([road],top,bottom-top,1,roadWidth);
  g.restore();return true;
}
