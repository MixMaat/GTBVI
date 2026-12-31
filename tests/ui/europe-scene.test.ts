import { afterEach, expect, it, vi } from 'vitest';
import { drawEurope } from '../../src/ui/europe-scene';
import { sceneryOptions, sceneryTravelOffset } from '../../src/ui/scenery-627';
import { environmentPicker,trainingEnvironmentPicker } from '../../src/ui/environment-picker';
import { importRoute,exportRoute,makeProfile } from '../../src/services/routes/creator';
import { validateTraining } from '../../src/services/training/model';
import { riderLabel } from '../../src/ui/rider-choice';
afterEach(()=>vi.unstubAllGlobals());
it('selecteert landen bij alle rijdende spellen en arena’s in alle rijdende spellen behalve Vluchten',()=>{
 for(const game of ['sprint8','route','ftp-test','vluchten','speed','achtervolging'] as const){
  const ids=sceneryOptions(game).map(([id])=>id);expect(ids).toContain('italy');expect(ids).toContain('france');expect(ids.includes('colosseum')).toBe(game!=='vluchten');expect(ids.includes('roubaix')).toBe(game!=='vluchten');
  const picker=environmentPicker(game);expect(picker.querySelector('[data-environment=italy] img')?.getAttribute('src')).toContain(game==='sprint8'?'italy-crowd-preview.webp':'italy-preview.webp');
  for(const id of ['colosseum','roubaix']){const tile=picker.querySelector(`[data-environment=${id}] img`);if(game==='vluchten')expect(tile).toBeNull();else expect(tile?.getAttribute('src')).toContain(`${id}-${game==='sprint8'?'':'quiet-'}preview.webp`);}
 }
 const picker=trainingEnvironmentPicker();expect(picker.querySelector('[data-environment=colosseum] img')?.getAttribute('src')).toContain('training-colosseum-preview.webp');expect(picker.querySelector('[data-environment=eiffel] img')?.getAttribute('src')).toContain('training-eiffel-preview.webp');
 for(const preferredEnvironment of ['italy','france','colosseum','roubaix'])expect(importRoute(exportRoute({...makeProfile('Test',[{km:1,grade:0}]),preferredEnvironment})).preferredEnvironment).toBe(preferredEnvironment);
 for(const preferredEnvironment of ['colosseum','eiffel'])expect(validateTraining({name:'Test',segments:[{mode:'erg',seconds:60,target:70}],preferredEnvironment}).preferredEnvironment).toBe(preferredEnvironment);
 expect(riderLabel('maya')).toBe('Maya');expect(riderLabel('axel')).toBe('Axel');
});
it('tekent de juiste weg, richting en publiek, met een veilige laadfallback',()=>{
 class ReadyImage {src='';complete=true;naturalWidth=1600;naturalHeight=533;}
 vi.stubGlobal('Image',ReadyImage);
 const calls:{src:string;x:number;y:number;h:number}[]=[];
 const g={save(){},restore(){},beginPath(){},rect(){},clip(){},fillRect(){},drawImage(im:ReadyImage,x:number,y:number,_w:number,h:number){calls.push({src:im.src,x,y,h});}} as unknown as CanvasRenderingContext2D;
 for(const env of ['italy','france','colosseum','roubaix'] as const)for(const game of ['sprint8','vluchten','route','ftp-test','speed','achtervolging'] as const){
  calls.length=0;const offset=sceneryTravelOffset(game,20);expect(offset).toBe(game==='sprint8'?-20:20);expect(drawEurope(g,1280,720,310,560,offset,game==='sprint8',env)).toBe(true);
  expect(calls.some(c=>c.src.includes(`${env}-road.webp`)&&Math.abs(c.x+offset)<1e-8&&c.y===310&&c.h===250)).toBe(true);
  expect(calls.some(c=>c.src.includes('crowd-'))).toBe(game==='sprint8');
 }
});
