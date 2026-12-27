import { advanceCycle } from './animation-clock';
import { riderSheet } from './rider-choice';
export const trainingLocations = [ ['ocean-drive','Ocean Drive Fitness – baai'], ['skyline','Skyline Penthouse'], ['underground','Underground Gym'], ['sunset-villa','Sunset Villa'], ['vault','Kluis (tijdelijke vijfde locatie)'] ] as const;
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
  const background = load(location === 'vault' ? `${root}vault/vault-room-01.webp` : `${root}training/training-${location}.webp`);
  const fallback = load(`${root}vault/vault-room-01.webp`);
  const base = load(`${root}vault/vault-bike-trainer-base.webp`);
  const roller = load(`${root}vault/vault-bike-trainer-roller-01.webp`);
  const cyclist = load(riderSheet(rider));
  let phase = 0, last: number | undefined;
  return (g: CanvasRenderingContext2D, rpm: number, running: boolean, now: number) => {
    phase = advanceCycle(phase, running ? rpm : 0, last === undefined ? 0 : Math.min(250, now-last)); last = now;
    const ready = (im: HTMLImageElement) => im.complete && im.naturalWidth > 0;
    const img = (im: HTMLImageElement,x:number,y:number,w:number,h:number) => { if (ready(im)) g.drawImage(im,x,y,w,h); };
    g.fillStyle='#10071f'; g.fillRect(0,0,360,240);
    g.save(); g.scale(360/1920,360/1920);
    img(ready(background)?background:fallback,0,0,1920,1080);
    // Same wheel anchors and roller geometry as Open de kluis, centred in the training room.
    const scale=1.48, rx=960-192*scale, ry=location === 'vault' ? 285 : 375, rear=rx+82*scale, front=rx+302*scale, axle=ry+301*scale;
    const k=(front-rear)/702, bx=rear-159*k, by=axle+87*scale-57*k;
    img(base,bx,by,1040*k,137*k);
    for (const pos of [67,251,953]) { g.save(); g.translate(bx+pos*k,by+57*k); g.rotate(-phase*Math.PI*2); img(roller,-52*k,-52*k,104*k,104*k); g.restore(); }
    const frame=Math.floor(phase*8);
    if (ready(cyclist)) g.drawImage(cyclist,frame%4*384,Math.floor(frame/4)*384,384,384,rx,ry,384*scale,384*scale);
    g.restore();
  };
}
