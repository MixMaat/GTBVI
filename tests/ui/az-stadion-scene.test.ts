import { afterEach, expect, it, vi } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { drawScenery } from '../../src/ui/scenery';
import { sceneryOptions, sceneryPreference, sceneryTravelOffset, setSceneryPreference } from '../../src/ui/scenery-627';
import { environmentPicker, trainingEnvironmentPicker } from '../../src/ui/environment-picker';
import { exportRoute, importRoute, makeProfile } from '../../src/services/routes/creator';

const games = ['sprint8','route','ftp-test','speed','achtervolging'] as const;
afterEach(()=>{vi.unstubAllGlobals();for(const game of games)setSceneryPreference(game,'vice-city');});
it('gebruikt dezelfde stadionparallax en publiekshoogte als Philips, in beide rijrichtingen',()=>{
  let loaded=true;
  class ReadyImage {
    src=''; get complete(){return loaded;} naturalWidth=1600;
    get naturalHeight(){return this.src.includes('stadion-buildings')?272:this.src.includes('stadion-skyline')?503:533;}
  }
  vi.stubGlobal('Image',ReadyImage);
  const calls:{src:string;x:number;y:number;w:number;h:number}[]=[];
  const g={save(){},restore(){},beginPath(){},rect(){},clip(){},fillRect(){},
    drawImage(im:ReadyImage,_sx:number,_sy:number,_sw:number,_sh:number,x:number,y:number,w:number,h:number){calls.push({src:im.src,x,y,w,h});}
  } as unknown as CanvasRenderingContext2D;
  const top=310,bottom=560;
  for(const game of games){
    calls.length=0; const d=sceneryTravelOffset(game,20);
    expect(drawScenery(g,1280,720,top,bottom,d,game==='sprint8','az-stadion')).toBe(true);
    for(const [name,speed] of [['az-stadion-sky',0],['az-stadion-skyline.webp',.72],['az-stadion-buildings-01',.75],['az-stadion-sidewalk',.86],['az-stadion-road',1]] as const){
      // Match the exact sky filename rather than the skyline prefix.
      const token=name==='az-stadion-sky'?'az-stadion-sky.webp':name;
      expect(calls.some(c=>c.src.includes(token)&&Math.abs(c.x+d*speed)<1e-8)).toBe(true);
    }
    expect(calls.some(c=>c.src.includes('az-stadion-skyline-02'))).toBe(true);
    expect(calls.some(c=>c.src.includes('az-stadion-buildings-02'))).toBe(true);
    expect(calls.some(c=>c.src.includes('psv-crowd'))).toBe(false);
    const crowd=calls.filter(c=>c.src.includes('alkmaar-az-crowd'));
    expect(crowd.length>0).toBe(game==='sprint8');
    if(game==='sprint8')expect(crowd.some(c=>c.src.includes('alkmaar-az-crowd-01')&&Math.abs(c.x+d*.86)<1e-8)).toBe(true);
    for(const c of crowd){
      expect(c.h).toBeCloseTo(top*.42,8);
      expect(c.y+c.h).toBeCloseTo(top+(bottom-top)*.28,8);
      expect((c.w-.5)/c.h).toBeCloseTo(1600/533,8);
    }
    expect(calls.filter(c=>c.src.includes('az-stadion-road')).every(c=>c.y===top&&c.h===bottom-top)).toBe(true);
  }
  for(const [w,h] of [[390,844],[844,390]] as const){
    calls.length=0;expect(drawScenery(g,w,h,h*.43,h*.77,-10000,true,'az-stadion')).toBe(true);
    expect(calls.some(c=>c.src.includes('alkmaar-az-crowd'))).toBe(true);
    calls.length=0;expect(drawScenery(g,w,h,h*.43,h*.77,-10000,false,'az-stadion')).toBe(true);
    expect(calls.some(c=>c.src.includes('alkmaar-az-crowd'))).toBe(false);
  }
  loaded=false;calls.length=0;expect(drawScenery(g,1280,720,top,bottom,0,false,'az-stadion')).toBe(true);
  expect(calls).toHaveLength(0);
});
it('biedt een afzonderlijke stadionkeuze en behoudt de AZ-trainingslocatie en Studio-routevoorkeur',()=>{
  for(const game of games){
    const picker=environmentPicker(game);
    const tile=picker.querySelector<HTMLButtonElement>('[data-environment="az-stadion"]')!;
    expect(tile.querySelector('img')?.src).toContain(game==='sprint8'?'az-stadion-preview.webp':'az-stadion-quiet-preview.webp');
    tile.click();expect(sceneryPreference(game)).toBe('az-stadion');
  }
  setSceneryPreference('route','alkmaar');expect(sceneryPreference('sprint8')).toBe('az-stadion');
  for(const game of ['vluchten','training'] as const)expect(sceneryOptions(game).some(([id])=>id==='az-stadion')).toBe(false);
  expect(trainingEnvironmentPicker().querySelector('[data-environment="az-stadion"] img')?.getAttribute('src')).toContain('training-az-stadion-preview.webp');
  const r={...makeProfile('AZ',[{km:1,grade:0}]),preferredEnvironment:'az-stadion'};
  expect(importRoute(exportRoute(r)).preferredEnvironment).toBe('az-stadion');
  for(const file of ['az-stadion-sky','az-stadion-skyline','az-stadion-skyline-02','az-stadion-buildings-01','az-stadion-buildings-02','az-stadion-sidewalk','az-stadion-road','az-stadion-preview','alkmaar-az-crowd-01','alkmaar-az-crowd-02','alkmaar-az-crowd-03'])expect(existsSync(`src/assets/scenery/${file}.webp`)).toBe(true);
  for(const file of ['alkmaar-preview','az-stadion-preview'])expect(existsSync(`public/assets/scenery/${file}.webp`)).toBe(true);
  for(const file of ['public/studio/index.html','public/studio.html']){
    const html=readFileSync(file,'utf8');expect(html).toContain('value="az-stadion"');expect(html).toContain("['az-stadion','AZ Stadion']");
  }
  const doc=new DOMParser().parseFromString(readFileSync('public/playbook/index.html','utf8'),'text/html');
  const previews=[...doc.querySelectorAll<HTMLImageElement>('.alkmaar-location img')];
  expect(previews.map(img=>img.alt)).toEqual(['Alkmaar','AZ Stadion']);
  for(const img of previews){expect(img.classList.contains('loc')).toBe(true);expect(existsSync('public/playbook/'+img.getAttribute('src'))).toBe(true);}
});
