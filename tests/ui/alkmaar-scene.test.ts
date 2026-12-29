import { afterEach, expect, it, vi } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { alkmaarSequence } from '../../src/ui/alkmaar-scene';
import { drawScenery } from '../../src/ui/scenery';
import { sceneryTravelOffset, sceneryPreference, setSceneryPreference, type SceneryGame } from '../../src/ui/scenery-627';
import { environmentPicker, trainingEnvironmentPicker } from '../../src/ui/environment-picker';
import { createTrainingScene, trainingLocation, setTrainingLocation } from '../../src/ui/training-scene';
import { validateTraining } from '../../src/services/training/model';
import { exportRoute, importRoute, makeProfile } from '../../src/services/routes/creator';
const games = ['sprint8','route','ftp-test','vluchten','speed','achtervolging'] as const satisfies readonly SceneryGame[];
afterEach(()=>{vi.unstubAllGlobals();for(const game of games)setSceneryPreference(game,'vice-city');setTrainingLocation('ocean-drive');});
it('houdt de weg en parallax tegengesteld aan de fietsrichting en houdt de overgangsstroken in vaste volgorde',()=>{
  class ReadyImage {src='';complete=true;naturalWidth=1600;naturalHeight=533;}
  vi.stubGlobal('Image',ReadyImage);
  const calls:{src:string;x:number;y:number;h:number}[]=[];
  const g={save(){},restore(){},beginPath(){},rect(){},clip(){},fillRect(){},drawImage(im:ReadyImage,x:number,y:number,_w:number,h:number){calls.push({src:im.src,x,y,h});}} as unknown as CanvasRenderingContext2D;
  for(const game of games){
    calls.length=0;const offset=sceneryTravelOffset(game,20);
    expect(drawScenery(g,1280,720,310,560,offset,game==='sprint8','alkmaar')).toBe(true);
    expect(offset).toBe(['sprint8','ftp-test','vluchten'].includes(game)?-20:20);
    expect(calls.some(c=>c.src.includes('alkmaar-road')&&Math.abs(c.x+offset)<1e-8&&c.y===310&&c.h===250)).toBe(true);
    expect(calls.some(c=>c.src.includes('alkmaar-sky')&&c.x===0)).toBe(true);
    expect(calls.some(c=>c.src.includes('alkmaar-az-crowd')&&Math.abs(c.x+offset*.80)<1e-8)).toBe(game==='sprint8');
    expect(calls.some(c=>c.src.includes('alkmaar-az-crowd'))).toBe(game==='sprint8');
    expect(calls.some(c=>c.src.includes('psv-crowd'))).toBe(false);
  }
  const width=310*.92*1600/533;
  for(const sign of [-1,1])for(let i=0;i<alkmaarSequence.length;i++){
    calls.length=0;const index=((i*sign)%alkmaarSequence.length+alkmaarSequence.length)%alkmaarSequence.length;
    expect(drawScenery(g,80,720,310,560,(i*sign+.5)*width/.32,false,'alkmaar')).toBe(true);
    const tile=alkmaarSequence[index]!;
    expect(calls.some(c=>c.src.includes(tile))).toBe(true);
    if(!tile.includes('buildings-01'))expect(calls.some(c=>c.src.includes('cheese-'))).toBe(false);
  }
  for(const [w,h] of [[390,844],[844,390]]){calls.length=0;expect(drawScenery(g,w!,h!,h!*.43,h!*.8,-10000,false,'alkmaar')).toBe(true);expect(calls.some(c=>c.src.includes('alkmaar-road'))).toBe(true);}
});
it('toont Alkmaar in elk buitenspel, bewaart voorkeuren per spel en biedt een aparte AZ-trainingsruimte',()=>{
  for(const game of games){
    const p=environmentPicker(game);const tile=p.querySelector<HTMLButtonElement>('[data-environment=alkmaar]')!;
    expect(tile.querySelector('img')?.src).toContain(game==='sprint8'?'alkmaar-preview.webp':'alkmaar-quiet-preview.webp');tile.click();expect(sceneryPreference(game)).toBe('alkmaar');
    expect(localStorage.getItem(`gtb-scenery-627-${game}`)).toBe('alkmaar');
  }
  setSceneryPreference('speed','vice-city');expect(sceneryPreference('sprint8')).toBe('alkmaar');
  const p=trainingEnvironmentPicker();const tile=p.querySelector<HTMLButtonElement>('[data-environment=az-stadion]')!;
  expect(tile.querySelector('img')?.src).toContain('training-az-stadion-preview.webp');tile.click();expect(trainingLocation()).toBe('az-stadion');
  expect(localStorage.getItem('gtb-training-location-v1')).toBe('az-stadion');
  expect(sceneryPreference('route')).toBe('alkmaar');
});
it('laadt de AZ-trainingsachtergrond en bewaart de nieuwe Studio-voorkeuren in JSON',()=>{
  class ReadyImage {src='';complete=true;naturalWidth=1920;naturalHeight=1080;}
  vi.stubGlobal('Image',ReadyImage);setTrainingLocation('az-stadion');const sources:string[]=[];
  const g={save(){},restore(){},scale(){},fillRect(){},translate(){},rotate(){},drawImage(im:ReadyImage){sources.push(im.src);}} as unknown as CanvasRenderingContext2D;
  createTrainingScene('player')(g,90,true,0);expect(sources[0]).toContain('training-az-stadion.webp');
  const t={name:'AZ',segments:[{mode:'erg' as const,seconds:60,target:80}],preferredEnvironment:'az-stadion'};
  expect(validateTraining(t).preferredEnvironment).toBe('az-stadion');
  const r={...makeProfile('R',[{km:1,grade:0}]),preferredEnvironment:'alkmaar'};expect(importRoute(exportRoute(r)).preferredEnvironment).toBe('alkmaar');
  for(const path of ['public/studio/index.html','public/studio.html']){const html=readFileSync(path,'utf8');expect(html).toContain('value="alkmaar"');expect(html).toContain("['az-stadion','Uitzicht op AZ Stadion']");}
  for(const file of [...alkmaarSequence,'alkmaar-road.webp','alkmaar-sidewalk.webp','alkmaar-sky.webp','alkmaar-skyline.webp','alkmaar-preview.webp','alkmaar-az-crowd-01.webp','alkmaar-az-crowd-02.webp','alkmaar-az-crowd-03.webp'])expect(existsSync(`src/assets/scenery/${file}`)).toBe(true);
  for(const file of ['public/assets/scenery/alkmaar-preview.webp','public/assets/training/training-az-stadion.webp','public/assets/training/training-az-stadion-preview.webp'])expect(existsSync(file)).toBe(true);
});
