import { customWindow, drawCover, readCustomPhoto } from './training-custom-photo';
import { advanceCycle } from './animation-clock';
import { riderSheet } from './rider-choice';
export const trainingLocations = [ ['ocean-drive','Ocean Drive Fitness – baai'], ['skyline','Skyline Penthouse'], ['underground','Underground Gym'], ['sunset-villa','Sunset Villa'], ['philips-stadion','Uitzicht op Philips Stadion'], ['stal','De Stal'], ['custom','Eigen uitzicht'], ['az-stadion','Uitzicht op AZ Stadion'], ['colosseum','Uitzicht op het Colosseum'], ['eiffel','Uitzicht op de Eiffeltoren'], ['de-kuip','Uitzicht op De Kuip'] ] as const;
type Location = typeof trainingLocations[number][0];
let selected: Location = 'ocean-drive';
const key = 'gtb-training-location-v1';
export function trainingLocation(): Location {
  try { const v = localStorage.getItem(key); if (trainingLocations.some(([id]) => id === v)) return v as Location; } catch { /* optional storage */ }
  return selected;
}
export function setTrainingLocation(v: string): void {
  if (!trainingLocations.some(([id]) => id === v)) return;
  selected = v as Location; try { localStorage.setItem(key, selected); } catch { /* optional storage */ }
}
export function createTrainingScene(rider: unknown) {
  const root = `${import.meta.env.BASE_URL}assets/`;
  const load = (url: string) => { const im = new Image(); im.src = url; return im; };
  const location = trainingLocation();
  const background = load(`${root}training/training-${location==='custom'?'custom-frame':location}.webp`);
  const defaultView=location==='custom'?load(`${root}training/training-custom-default-view.webp`):undefined;
  const saved=location==='custom'?readCustomPhoto():null;
  const customView=saved?load(saved):undefined;
  const fallback = load(`${root}vault/vault-room-01.webp`);
  const base = load(`${root}vault/vault-bike-trainer-base.webp`);
  const roller = load(`${root}vault/vault-bike-trainer-roller-01.webp`);
  const cyclist = load(riderSheet(rider));
  let phase = 0, coachPhase = 0, coachId = "", coachImage: HTMLImageElement | undefined, last: number | undefined;
  return (g: CanvasRenderingContext2D, rpm: number, running: boolean, now: number, partner = "maya", partnerRpm = 85) => {
    coachPhase = advanceCycle(coachPhase, running ? partnerRpm : 0, last === undefined ? 0 : Math.min(250, now-last));
    if (coachId !== partner) { coachId=partner; coachImage=load(riderSheet(partner)); }
    phase = advanceCycle(phase, running ? rpm : 0, last === undefined ? 0 : Math.min(250, now-last)); last = now;
    const ready = (im: HTMLImageElement) => im.complete && im.naturalWidth > 0;
    const img = (im: HTMLImageElement,x:number,y:number,w:number,h:number) => { if (ready(im)) g.drawImage(im,x,y,w,h); };
    g.fillStyle='#10071f'; g.fillRect(0,0,360,240);
    g.save(); g.scale(360/1920,360/1920);
    if(location==='custom'&&ready(background)){
      const view=customView&&ready(customView)?customView:defaultView;
      if(view&&ready(view))drawCover(g,view,customWindow.x,customWindow.y,customWindow.width,customWindow.height);
      img(background,0,0,1920,1080);
    }else img(ready(background)?background:fallback,0,0,1920,1080);
    // Same wheel anchors and roller geometry as Open de kluis, centred in the training room.
    const drawRider=(cyclist:HTMLImageElement,phase:number,center:number,ry:number,scale:number)=>{
    const rx=center-192*scale, rear=rx+82*scale, front=rx+302*scale, axle=ry+301*scale;
    const k=(front-rear)/702, bx=rear-159*k, by=axle+87*scale-57*k;
    img(base,bx,by,1040*k,137*k);
    for (const pos of [67,251,953]) { g.save(); g.translate(bx+pos*k,by+57*k); g.rotate(-phase*Math.PI*2); img(roller,-52*k,-52*k,104*k,104*k); g.restore(); }
    const frame=Math.floor(phase*8);
    if (ready(cyclist)) g.drawImage(cyclist,frame%4*384,Math.floor(frame/4)*384,384,384,rx,ry,384*scale,384*scale);
    };
    if(coachImage) drawRider(coachImage,coachPhase,1330,390,1.332);
    drawRider(cyclist,phase,590,375,1.48);
    g.restore();
  };
}
