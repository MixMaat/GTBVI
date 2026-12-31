import layout from '../assets/scenery/rotterdam-layout.json';
import { propTiles } from './prop-parallax';
import { wrapOffset } from './scenery-627';

// The city uses the same fixed tile order, depth and curb anchor as Alkmaar.
// A signed camera offset is passed in by the game; the art is never mirrored.
export const rotterdamSequence = layout.routeVariants.city.files;
const sky = 'rotterdam-sky.webp', skyline = 'rotterdam-skyline.webp';
const sidewalk = 'rotterdam-sidewalk.webp', road = 'rotterdam-road.webp';
export const feyenoordSupporters = layout.optionalCrowdLayer.files;
const placements: Record<string, readonly (readonly [string,number])[]> = {
  'rotterdam-buildings-01.webp': [['rotterdam-dock-crane-01.webp',.22],['rotterdam-containers-01.webp',.72]],
  'rotterdam-buildings-02.webp': [['rotterdam-tree-01.webp',.18],['rotterdam-streetlight-01.webp',.78]],
  'rotterdam-buildings-03.webp': [['rotterdam-bike-rack-01.webp',.30],['rotterdam-bollard-01.webp',.72]],
  'rotterdam-buildings-04.webp': [['rotterdam-streetlight-01.webp',.20],['rotterdam-bike-rack-01.webp',.76]],
  'rotterdam-buildings-05.webp': [['rotterdam-tree-01.webp',.24],['rotterdam-streetlight-01.webp',.82]],
};
const objects = new Map(layout.objects.map(o=>[o.file,o]));
const required = [sky, skyline, sidewalk, road, ...rotterdamSequence, ...new Set(Object.values(placements).flatMap(p=>p.map(([file])=>file)))];
const images = new Map<string,HTMLImageElement>();
function load(file:string):HTMLImageElement {
  let im=images.get(file);
  if(!im){im=new Image();im.src=`${import.meta.env.BASE_URL}assets/scenery/${file}`;images.set(file,im);}
  return im;
}
function ready(im:HTMLImageElement):boolean {return im.complete&&im.naturalWidth>0&&im.naturalHeight>0;}
export function preloadRotterdam(crowd=false):void {
  if(typeof Image!=='undefined') (crowd?[...required,...feyenoordSupporters]:required).forEach(load);
}
export function drawRotterdam(g:CanvasRenderingContext2D,w:number,h:number,top:number,bottom:number,offset:number,crowd=false):boolean {
  if(typeof Image==='undefined'||![w,h,top,bottom].every(Number.isFinite)||!(w>0&&top>0&&bottom>top&&h>=bottom))return false;
  preloadRotterdam(crowd);
  const d=Number.isFinite(offset)?offset:0;
  g.save();g.beginPath();g.rect(0,0,w,h);g.clip();g.fillStyle='#160f28';g.fillRect(0,0,w,h);
  if(!(crowd?[...required,...feyenoordSupporters]:required).every(f=>ready(load(f)))){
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
  const midHeight=top*.86,midWidth=midHeight*1600/533;
  strip(rotterdamSequence,top*.08,midHeight,.32,midWidth);
  const sidewalkTop=top*.94, roadWidth=(bottom-top)*1600/533;
  // Props are at the far edge of the sidewalk; never on the cycling surface.
  for(const {file,x} of propTiles(rotterdamSequence,midWidth,w,d))for(const [name,fraction] of placements[file]??[]){
    const o=objects.get(name),im=load(name);if(!o||!ready(im))continue;
    const height=o.displayHeightAtReference*top/layout.referenceViewport.roadTop,width=height*o.width/o.height;
    const left=x+midWidth*fraction-width*o.groundAnchorX/o.width;
    if(left+width>0&&left<w)g.drawImage(im,left,sidewalkTop-height*o.groundAnchorY/o.height,width,height);
  }
  strip([sidewalk],sidewalkTop,top*.06,.80,roadWidth);
  if(crowd) strip(feyenoordSupporters,top*.98-top*.30,top*.30,.80);
  strip([road],top,bottom-top,1,roadWidth);
  g.restore();return true;
}
