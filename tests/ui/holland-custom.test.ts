import { afterEach, expect, it, vi } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { drawScenery } from '../../src/ui/scenery';
import { sceneryTravelOffset, type SceneryGame } from '../../src/ui/scenery-627';
import { environmentPicker, trainingEnvironmentPicker } from '../../src/ui/environment-picker';
import { customWindow, drawCover, photoKey, readCustomPhoto, saveCustomPhoto } from '../../src/ui/training-custom-photo';
import { setTrainingLocation, createTrainingScene } from '../../src/ui/training-scene';
import { validateTraining } from '../../src/services/training/model';
import { exportRoute, importRoute, makeProfile } from '../../src/services/routes/creator';
afterEach(()=>{vi.unstubAllGlobals();localStorage.removeItem(photoKey);setTrainingLocation('ocean-drive');});
it('biedt Holland in ieder rijdend spel met eigen preview en tien trainingsomgevingen',()=>{
  const games:SceneryGame[]=['sprint8','route','ftp-test','vluchten','speed','achtervolging'];
  for(const game of games){const p=environmentPicker(game);expect(p.querySelector('[data-environment=holland] img')?.getAttribute('src')).toContain(game==='sprint8'?'holland-crowd-preview.webp':'holland-preview.webp');}
  const p=trainingEnvironmentPicker();expect(p.querySelectorAll('.gtb-environment-tile')).toHaveLength(10);
  expect(p.querySelector('[data-environment=stal] img')?.getAttribute('src')).toContain('training-stal-preview.webp');
  expect(p.querySelector('[data-environment=custom] img')?.getAttribute('src')).toContain('training-custom-preview.webp');
  expect(p.textContent).toContain('Foto kiezen');
});
it('tekent Holland met de juiste bewegingsrichting, grasberm en dieren, zonder stadsachtergrond',()=>{
  class ReadyImage {src='';complete=true;naturalWidth=1600;naturalHeight=533;}
  vi.stubGlobal('Image',ReadyImage);
  const calls:{src:string;x:number;y:number;h:number}[]=[];
  const g={save(){},restore(){},beginPath(){},rect(){},clip(){},fillRect(){},drawImage(im:ReadyImage,x:number,y:number,_w:number,h:number){calls.push({src:im.src,x,y,h});}} as unknown as CanvasRenderingContext2D;
  for(const game of ['sprint8','ftp-test','vluchten','route','speed','achtervolging'] as const){
    calls.length=0;const offset=sceneryTravelOffset(game,20);expect(drawScenery(g,1280,720,310,560,offset,false,'holland')).toBe(true);
    expect(calls.some(c=>c.src.includes('holland-road')&&Math.abs(c.x+offset)<1e-8&&c.y===310&&c.h===250)).toBe(true);
    expect(calls.some(c=>/holland-(cow|horse|sheep)/.test(c.src))).toBe(true);
    expect(calls.every(c=>c.src.includes('holland-'))).toBe(true);
  }
  calls.length=0;expect(drawScenery(g,1280,720,310,560,-20,true,'holland')).toBe(true);
  expect(calls.some(c=>/\/crowd-0[123]\.webp/.test(c.src))).toBe(true);
  expect(calls.every(c=>!c.src.includes('psv-crowd')&&!c.src.includes('az-crowd'))).toBe(true);
  for(const [w,h] of [[390,844],[844,390]]){calls.length=0;expect(drawScenery(g,w!,h!,h!*.43,h!*.8,-10000,false,'holland')).toBe(true);expect(calls.some(c=>c.src.includes('holland-road'))).toBe(true);}
});
it('houdt de foto lokaal en tekent hem achter het transparante kader; reset is mogelijk',async()=>{
  expect(customWindow).toEqual(JSON.parse(readFileSync('public/assets/training/training-custom-layout.json','utf8')));
  for(const file of ['training-custom-frame','training-custom-default-view','training-custom-preview','training-stal'])expect(existsSync(`public/assets/training/${file}.webp`)).toBe(true);
  await expect(saveCustomPhoto(new File(['x'],'bad.svg',{type:'image/svg+xml'}))).rejects.toThrow();
  const photo='data:image/jpeg;base64,abc';localStorage.setItem(photoKey,photo);expect(readCustomPhoto()).toBe(photo);
  class ReadyImage {src='';complete=true;naturalWidth=1600;naturalHeight=900;}
  vi.stubGlobal('Image',ReadyImage);setTrainingLocation('custom');const sources:string[]=[];
  const g={save(){},restore(){},scale(){},fillRect(){},translate(){},rotate(){},drawImage(im:ReadyImage){sources.push(im.src);}} as unknown as CanvasRenderingContext2D;
  createTrainingScene('player')(g,90,true,0);expect(sources[0]).toBe(photo);expect(sources[1]).toContain('training-custom-frame.webp');
  const p=trainingEnvironmentPicker();[...p.querySelectorAll('button')].find(b=>b.textContent==='Standaarduitzicht herstellen')!.click();expect(readCustomPhoto()).toBeNull();
  sources.length=0;createTrainingScene('player')(g,90,true,0);expect(sources[0]).toContain('training-custom-default-view.webp');
  const drawImage=vi.fn();drawCover({drawImage} as unknown as CanvasRenderingContext2D,new ReadyImage() as unknown as HTMLImageElement,0,0,100,100);expect(drawImage.mock.calls[0]?.slice(1)).toEqual([350,0,900,900,0,0,100,100]);
});
it('bewaart de geldige Studio-voorkeur in JSON zonder de foto mee te sturen',()=>{
  const t={name:'T',segments:[{mode:'erg' as const,seconds:60,target:80}],preferredEnvironment:'custom'};expect(validateTraining(t).preferredEnvironment).toBe('custom');expect(validateTraining({...t,preferredEnvironment:'unknown'}).preferredEnvironment).toBeUndefined();
  const r={...makeProfile('R',[{km:1,grade:0}]),preferredEnvironment:'holland'};expect(importRoute(exportRoute(r)).preferredEnvironment).toBe('holland');expect(importRoute(exportRoute({...r,preferredEnvironment:'invalid'})).preferredEnvironment).toBeUndefined();
  for(const path of ['public/studio/index.html','public/studio.html']){const html=readFileSync(path,'utf8');expect(html).toContain('Voorkeursomgeving');expect(html).toContain('preferredEnvironment');expect(html).not.toContain(photoKey);}
});
it('verkleint een geldige foto lokaal en geeft de tijdelijke URL vrij',async()=>{
  const create=vi.fn(()=> 'blob:local-photo'), revoke=vi.fn();
  vi.stubGlobal('URL',class extends URL {static createObjectURL=create;static revokeObjectURL=revoke;});
  class DecodedImage {naturalWidth=2000;naturalHeight=1000;onload:(()=>void)|null=null;set src(_v:string){queueMicrotask(()=>this.onload?.());}}
  vi.stubGlobal('Image',DecodedImage);
  const drawImage=vi.fn(), data='data:image/jpeg;base64,abc';
  vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue({drawImage,fillRect(){}} as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype,'toDataURL').mockReturnValue(data);
  try{await saveCustomPhoto(new File(['x'],'foto.jpg',{type:'image/jpeg'}));expect(readCustomPhoto()).toBe(data);expect(drawImage).toHaveBeenCalledTimes(1);expect(revoke).toHaveBeenCalledWith('blob:local-photo');}finally{vi.restoreAllMocks();}
});
