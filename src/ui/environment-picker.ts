import { preloadEurope } from './europe-scene';
import { preloadAlkmaar } from './alkmaar-scene';
import { preloadHolland } from './holland-scene';
import { preloadRotterdam } from './rotterdam-scene';
import { customPhotoControls, refreshCustomTile } from './training-custom-photo';
import { sceneryChoices, sceneryOptions, sceneryPreference, setSceneryPreference, type SceneryGame } from './scenery-627';
import { preloadAzStadion, preloadPhilipsStadion, preloadDeKuip } from './philips-stadion-scene';
import { trainingLocations, trainingLocation, setTrainingLocation } from './training-scene';
type Choice = readonly [string, string, string];
function picker(choices: readonly Choice[], selected: () => string, change: (v:string) => void, heading = 'OMGEVING'): HTMLElement {
  const box = document.createElement('div'); box.className = 'gtb-environment-picker';
  box.setAttribute('role','group'); box.setAttribute('aria-label',heading);
  const title = document.createElement('strong'); title.textContent = heading; box.append(title);
  const grid = document.createElement('div'); grid.className = 'gtb-environment-grid'; box.append(grid);
  const buttons: HTMLButtonElement[] = [];
  const update = () => buttons.forEach(b => b.setAttribute('aria-pressed',String(b.dataset.environment === selected())));
  for (const [id,label,src] of choices) {
    const b = document.createElement('button'); b.type='button'; b.dataset.environment=id; b.className='gtb-environment-tile';
    const im = document.createElement('img'); im.src=src; im.alt=''; im.loading='lazy';
    im.onerror=()=>{im.hidden=true;};
    const text = document.createElement('span'); text.textContent=label; b.append(im,text);
    b.onclick=()=>{change(id);update();}; buttons.push(b); grid.append(b);
  }
  update(); return box;
}
const sceneryPreviews: Record<typeof sceneryChoices[number][0], string> = {
  italy: new URL('../assets/scenery/italy-preview.webp',import.meta.url).href,
  france: new URL('../assets/scenery/france-preview.webp',import.meta.url).href,
  colosseum: new URL('../assets/scenery/colosseum-preview.webp',import.meta.url).href,
  roubaix: new URL('../assets/scenery/roubaix-preview.webp',import.meta.url).href,
  'az-stadion': new URL('../assets/scenery/az-stadion-preview.webp',import.meta.url).href,
  'alkmaar': new URL('../assets/scenery/alkmaar-preview.webp',import.meta.url).href,
  'holland': new URL('../assets/scenery/holland-preview.webp',import.meta.url).href,
  'vice-city': new URL('../assets/scenery/vice-city-buildings-01.webp',import.meta.url).href,
  'ocean-drive': `${import.meta.env.BASE_URL}scenery-627/ocean-drive/ocean-drive-hotel-01.webp`,
  'philips-stadion': new URL('../assets/scenery/philips-stadion-preview.webp',import.meta.url).href,
  'eindhoven': new URL('../assets/scenery/eindhoven-preview.webp',import.meta.url).href,
  'suburbia': `${import.meta.env.BASE_URL}scenery-627/suburbia/suburbia-distant-skyline-loop.webp`,
  rotterdam: `${import.meta.env.BASE_URL}assets/scenery/rotterdam-preview.webp`,
  'de-kuip': `${import.meta.env.BASE_URL}assets/scenery/de-kuip-preview.webp`,
};
const sprintPreviews: Partial<Record<typeof sceneryChoices[number][0], string>> = {
  italy: new URL('../assets/scenery/italy-crowd-preview.webp',import.meta.url).href,
  france: new URL('../assets/scenery/france-crowd-preview.webp',import.meta.url).href,
  eindhoven: new URL('../assets/scenery/eindhoven-psv-preview.webp',import.meta.url).href,
  holland: new URL('../assets/scenery/holland-crowd-preview.webp',import.meta.url).href,
  rotterdam: `${import.meta.env.BASE_URL}assets/scenery/rotterdam-crowd-preview.webp`,
};
const quietPreviews: Partial<Record<typeof sceneryChoices[number][0], string>> = {
  alkmaar: new URL('../assets/scenery/alkmaar-quiet-preview.webp',import.meta.url).href,
  italy: new URL('../assets/scenery/italy-preview.webp',import.meta.url).href,
  france: new URL('../assets/scenery/france-preview.webp',import.meta.url).href,
  colosseum: new URL('../assets/scenery/colosseum-quiet-preview.webp',import.meta.url).href,
  roubaix: new URL('../assets/scenery/roubaix-quiet-preview.webp',import.meta.url).href,
  'az-stadion': new URL('../assets/scenery/az-stadion-quiet-preview.webp',import.meta.url).href,
  'philips-stadion': new URL('../assets/scenery/philips-stadion-quiet-preview.webp',import.meta.url).href,
  'de-kuip': `${import.meta.env.BASE_URL}assets/scenery/de-kuip-quiet-preview.webp`,
};
function preloadSelected(game:SceneryGame):void {
  const id=sceneryPreference(game);
  preloadEurope(id);
  if(id==='philips-stadion')preloadPhilipsStadion();
  if(id==='az-stadion')preloadAzStadion();
  if(id==='holland')preloadHolland();
  if(id==='alkmaar')preloadAlkmaar();
  if(id==='rotterdam')preloadRotterdam(game==='sprint8');
  if(id==='de-kuip')preloadDeKuip(game==='sprint8');
}
export function environmentPicker(game: SceneryGame): HTMLElement {
  preloadSelected(game);
  return picker(sceneryOptions(game).map(([id,label]):Choice=>[id,label,(game === 'sprint8' ? sprintPreviews[id] : quietPreviews[id]) ?? sceneryPreviews[id]]),()=>sceneryPreference(game),v=>{
    setSceneryPreference(game,v);
    preloadSelected(game);
  });
}
export function trainingEnvironmentPicker(): HTMLElement {
  const box=picker(trainingLocations.map(([id,label]):Choice=>[id,label,`${import.meta.env.BASE_URL}assets/training/training-${id==='custom'?'custom-preview':id==='stal'?'stal-preview':['az-stadion','colosseum','eiffel','de-kuip'].includes(id)?`${id}-preview`:id}.webp`]),trainingLocation,setTrainingLocation,'TRAININGSOMGEVING');
  const tile=box.querySelector<HTMLImageElement>('[data-environment=custom] img')!;
  const refresh=()=>refreshCustomTile(tile);
  box.append(customPhotoControls(refresh));refresh();return box;
}
