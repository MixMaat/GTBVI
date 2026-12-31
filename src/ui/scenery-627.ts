import { assets, environments } from './scenery-627-data';
export const sceneryChoices = [['vice-city','Vice City'],['ocean-drive','Ocean Drive'],['suburbia','Suburbia'],['eindhoven','Eindhoven'],['philips-stadion','Philips Stadion'],['holland','Holland'],['alkmaar','Alkmaar'],['az-stadion','AZ Stadion'],['italy','Italië'],['france','Frankrijk'],['colosseum','Colosseum'],['roubaix','Wielerbaan Roubaix'],['rotterdam','Rotterdam'],['de-kuip','De Kuip']] as const;
export type SceneryChoice = typeof sceneryChoices[number][0];
const key = 'gtb-scenery-627';
export function validScenery(value: unknown): SceneryChoice {
  return sceneryChoices.some(([id]) => id === value) ? value as SceneryChoice : 'vice-city';
}
export type SceneryGame = 'vluchten' | 'route' | 'speed' | 'achtervolging' | 'training' | 'sprint8' | 'ftp-test';
export function sceneryOptions(game: SceneryGame) {
  return sceneryChoices.filter(([id]) => {
    if (id === 'colosseum' || id === 'roubaix') return ['sprint8','route','ftp-test','speed','achtervolging'].includes(game);
    if (id === 'italy' || id === 'france') return game !== 'training';
    if (id === 'holland' || id === 'alkmaar' || id === 'rotterdam') return game !== 'training';
    if (id === 'philips-stadion' || id === 'az-stadion' || id === 'de-kuip') return ['sprint8','route','ftp-test','speed','achtervolging'].includes(game);
    if (id === 'eindhoven') return game !== 'training';
    return true;
  });
}
function gameScenery(game: SceneryGame, value: unknown): SceneryChoice {
  // Eindhoven and Philips Stadion are independent choices; retain saved IDs.
  const id = validScenery(value);
  return sceneryOptions(game).some(([option])=>option===id) ? id : 'vice-city';
}
const preferences = new Map<SceneryGame, SceneryChoice>();
export function sceneryPreference(game: SceneryGame): SceneryChoice {
  try { return preferences.get(game) ?? gameScenery(game,localStorage.getItem(`${key}-${game}`)); } catch { return preferences.get(game) ?? 'vice-city'; }
}
export function setSceneryPreference(game: SceneryGame, value: unknown): void {
  const selected = gameScenery(game,value); preferences.set(game, selected);
  try { localStorage.setItem(`${key}-${game}`, selected); } catch { /* storage optional */ }
}
const images = new Map<string, HTMLImageElement>();
function image(file: string): HTMLImageElement | undefined {
  if (typeof Image === 'undefined') return undefined;
  let im = images.get(file);
  if (!im) { im = new Image(); im.src = `${import.meta.env.BASE_URL}scenery-627/${file.replace(/\.png$/, '.webp')}`; images.set(file, im); }
  return im.complete && im.naturalWidth > 0 ? im : undefined;
}
// The scenery renderer subtracts the signed travel offset. Left-facing
// riders require negative travel; right-facing route riders positive travel.
// Vluchten (solo and multiplayer) has right-facing riders, like FTP and Route.
export function sceneryTravelOffset(game: SceneryGame, distance: number): number {
  return game === 'sprint8' ? -distance : distance;
}
export function wrapOffset(offset: number, period: number): number {
  return (( (Number.isFinite(offset) ? offset : 0) % period) + period) % period;
}
function pool(env: string, kind: string): string[] {
  const files = Object.keys(assets);
  const own = files.filter(f => f.startsWith(`${env}/`));
  const shared = files.filter(f => f.startsWith('shared/'));
  switch (kind) {
    case 'buildings': return own.filter(f => /-(hotel|building|restaurant|pavilion|beachbar|house|garage|shop|cafe)-/.test(f));
    case 'vegetation': return shared.filter(f => /-(palm|tree|shrub)-/.test(f));
    case 'street-objects': return shared.filter(f => /-(bench|bin|planter|streetlight|fence)-/.test(f));
    case 'beach-props': return own.filter(f => /-(umbrella|lounger|rope-barrier)-/.test(f));
    default: return [];
  }
}
export function drawModularScenery(g: CanvasRenderingContext2D,w:number,h:number,top:number,bottom:number,offset:number, env: SceneryChoice): boolean {
  const config = environments[env];
  if (!config || !(top>0 && bottom>top && h>=bottom && w>0)) return false;
  const scale = (bottom-top)/270;
  const sy = (y:number) => y<=558 ? y*top/558 : y<=828 ? top+(y-558)*scale : bottom+(y-828)*(h-bottom)/162;
  const required = config.layers.filter(l=>l.file).map(l=>l.file!);
  const ready = required.map(image).every(Boolean);
  if (!ready) return false;
  const d = Number.isFinite(offset) ? offset : 0;
  g.save(); g.beginPath(); g.rect(0,0,w,h); g.clip();
  g.fillStyle='#241034'; g.fillRect(0,0,w,h);
  for (const layer of config.layers) {
    const y=layer.y??0;
    if (layer.file) {
      const im=image(layer.file); const meta=assets[layer.file]; if (!im || !meta) continue;
      if (layer.repeat) {
        const height = layer.file.includes('sky-sunset') ? top : sy(y+meta[1])-sy(y);
        const width=meta[0]*scale;
        for(let x=-wrapOffset(d*layer.speed,width);x<w;x+=width) g.drawImage(im,x,sy(y),width+.5,height);
      } else {
        const height=(layer.displayHeight??meta[2])*scale, width=height*meta[0]/meta[1];
        g.drawImage(im,(layer.x??810)/1620*w-width/2,sy(y)-height,width,height);
      }
      continue;
    }
    const kind=layer.kind??''; const files=pool(env,kind); if (!files.length) continue;
    const spacing=(kind==='buildings'?570:kind==='vegetation'?235:kind==='beach-props'?360:390)*scale;
    const travel=d*layer.speed;
    const first=Math.floor(travel/spacing)-2;
    for(let i=first;i<=first+Math.ceil(w/spacing)+4;i++) {
      const idx=((i*7+Math.floor(i/5))%files.length+files.length)%files.length;
      const file=kind==='buildings'&&i===0?config.startLocationAsset:files[idx]!;
      const im=image(file), meta=assets[file]; if(!im||!meta) continue;
      const height=meta[2]*scale,width=height*meta[0]/meta[1];
      const x=i*spacing-travel+spacing*.5;
      g.drawImage(im,x-width/2,sy(y)-height,width,height);
    }
  }
  g.restore(); return true;
}
