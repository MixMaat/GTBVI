import italy from '../assets/scenery/italy-layout.json';
import france from '../assets/scenery/france-layout.json';
import colosseum from '../assets/scenery/colosseum-layout.json';
import roubaix from '../assets/scenery/roubaix-layout.json';
import { wrapOffset } from './scenery-627';
import { propTiles } from './prop-parallax';

type Europe = 'italy'|'france'|'colosseum'|'roubaix';
const layouts = {italy,france,colosseum,roubaix};
const urls = import.meta.glob('../assets/scenery/{italy,france,colosseum,roubaix}-*.webp',{eager:true,query:'?url',import:'default'}) as Record<string,string>;
const images = new Map<string,HTMLImageElement>();
function load(file:string):HTMLImageElement {let im=images.get(file);if(!im){im=new Image();im.src=urls[`../assets/scenery/${file}`]!;images.set(file,im);}return im;}
const ready=(im:HTMLImageElement)=>im.complete&&im.naturalWidth>0;
function isEurope(id:string):id is Europe{return Object.prototype.hasOwnProperty.call(layouts,id);}
function files(id:Europe):string[]{
 const l=layouts[id];
 const layers='layerOrder' in l?l.layerOrder:l.layers;
 return [...new Set([...layers.flatMap(x=>('files' in x&&x.files?x.files:'file' in x&&x.file?[x.file]:[])),...l.optionalCrowdLayer.files,...('objects' in l?l.objects.map(o=>o.file):[])])];
}
export function preloadEurope(id:string):void {if(typeof Image!=='undefined'&&isEurope(id))files(id).forEach(load);}
export function drawEurope(g:CanvasRenderingContext2D,w:number,h:number,top:number,bottom:number,offset:number,crowd:boolean,id:Europe):boolean {
 if(typeof Image==='undefined'||!(w>0&&top>0&&bottom>top&&h>=bottom))return false;
 preloadEurope(id);
 const l=layouts[id],d=Number.isFinite(offset)?offset:0,roadWidth=(bottom-top)*1600/533;
 g.save();g.beginPath();g.rect(0,0,w,h);g.clip();g.fillStyle='#160f28';g.fillRect(0,0,w,h);
 const required=files(id).filter(f=>!l.optionalCrowdLayer.files.includes(f)||crowd);
 if(!required.every(f=>ready(load(f)))){g.fillStyle='#302b37';g.fillRect(0,top,w,bottom-top);g.restore();return true;}
 const sky=load(`${id}-sky.webp`);g.drawImage(sky,0,0,w,top);
 const strip=(fs:readonly string[],y:number,height:number,speed:number,width?:number,onTile?:(file:string,x:number,tw:number)=>void)=>{
  const widths=fs.map(f=>width??height*load(f).naturalWidth/load(f).naturalHeight);
  const period=widths.reduce((a,b)=>a+b,0);
  if(!(period>0))return;
  for(let x=-wrapOffset(d*speed,period);x<w;)for(let i=0;i<fs.length;i++){
   const tw=widths[i]!,file=fs[i]!;
   if(x+tw>0&&x<w){g.drawImage(load(file),x,y,tw+.5,height);onTile?.(file,x,tw);}x+=tw;
  }
 };
 if('layerOrder' in l){
  for(const layer of l.layerOrder){if(layer.role==='sky')continue;
   const fs='files' in layer&&layer.files?layer.files:'file' in layer&&layer.file?[layer.file]:[];
   if(layer.role==='arena-floor')strip(fs,top,bottom-top,layer.speed,roadWidth);
   else if('yTopFraction' in layer&&typeof layer.yTopFraction==='number'&&typeof layer.yBottomFraction==='number'){
    const y=top*layer.yTopFraction,ht=top*(layer.yBottomFraction-layer.yTopFraction);
    strip(fs,y,ht,layer.speed,layer.role==='arena-verge'?roadWidth:undefined);
   }
  }
  if(crowd){const c=l.optionalCrowdLayer,ht=top*c.heightFractionOfRoadTop;const feet=top+(bottom-top)*c.feetDepthFractionOfArenaFloor;strip(c.files,feet-ht,ht,c.speed);}
 }else{
  const mid=l.routeVariants.exampleSequence, midWidth=top*.86*1600/533;
  strip([`${id}-skyline.webp`],top*.02,top*.80,.14);
  strip(mid,top*.08,top*.86,.32,midWidth);
  // Intermediate depth: props .55, buildings .32, sidewalk .8.
  // Ground anchors remain on the far edge of the sidewalk.
  const sidewalkTop=top*.94;
  for(const {file,x,tw} of propTiles(mid,midWidth,w,d)){
   const city=file.includes('buildings');
   const props=l.objects.filter(o=>city?/streetlight|planter|column|plane-tree/.test(o.file):/cypress|olive|fir|milestone|stone-wall/.test(o.file));
   for(let i=0;i<props.length;i++){const o=props[i]!,ht=o.displayHeightAtReference*top/l.referenceViewport.roadTop,ww=ht*o.width/o.height;const left=x+tw*(i+1)/(props.length+1)-ww*o.groundAnchorX/o.width;if(left+ww>0&&left<w)g.drawImage(load(o.file),left,sidewalkTop-ht*o.groundAnchorY/o.height,ww,ht);}
  }
  // Cover any small alpha fringe below the supplied ground anchor.
  strip([`${id}-sidewalk.webp`],sidewalkTop,top*.06,.8,roadWidth);
  if(crowd){const c=l.optionalCrowdLayer,ht=top*c.heightFractionOfRoadTop;strip(c.files,top*c.feetFractionOfRoadTop-ht,ht,c.speed);}
  strip([`${id}-road.webp`],top,bottom-top,1,roadWidth);
 }
 g.restore();return true;
}
