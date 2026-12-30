import { afterEach, expect, it, vi } from 'vitest';
import { drawAlkmaar } from '../../src/ui/alkmaar-scene';
import { drawEurope } from '../../src/ui/europe-scene';
import alkmaar from '../../src/assets/scenery/alkmaar-layout.json';
import italy from '../../src/assets/scenery/italy-layout.json';
import france from '../../src/assets/scenery/france-layout.json';

afterEach(()=>vi.unstubAllGlobals());

it('verankert straatobjecten aan de achterrand van de stoep bij beide rijrichtingen',()=>{
 class ReadyImage {src='';complete=true;naturalWidth=1600;naturalHeight=533;}
 vi.stubGlobal('Image',ReadyImage);
 const calls:{src:string;x:number;y:number;h:number}[]=[];
 const g={save(){},restore(){},beginPath(){},rect(){},clip(){},fillRect(){},drawImage(im:ReadyImage,x:number,y:number,_w:number,h:number){calls.push({src:im.src,x,y,h});}} as unknown as CanvasRenderingContext2D;
 for(const layout of [alkmaar,italy,france]){
  const id=layout.id as 'alkmaar'|'italy'|'france';
  const seen=new Set<string>();
  for(const [w,h,top,bottom] of [[720,440,248,368],[1280,720,310,560]] as const){
   for(const direction of [-1,1])for(let n=0;n<40;n++){
    const offset=direction*n*650;
    calls.length=0;
    const crowd=direction===-1;
    const ok=id==='alkmaar'?drawAlkmaar(g,w,h,top,bottom,offset,crowd):drawEurope(g,w,h,top,bottom,offset,crowd,id);
    expect(ok).toBe(true);
    const sidewalk=calls.findIndex(c=>c.src.includes(`${id}-sidewalk.webp`));
    expect(sidewalk).toBeGreaterThan(-1);
    expect(calls[sidewalk]!.y).toBeCloseTo(top*.94);
    for(const [index,c] of calls.entries()){
     const o=layout.objects.find(p=>c.src.includes(p.file));
     if(!o)continue;
     seen.add(o.file);
     expect(c.y+c.h*o.groundAnchorY/o.height).toBeCloseTo(calls[sidewalk]!.y,8);
     expect(index).toBeLessThan(sidewalk);
    }
   }
  }
  for(const o of layout.objects.filter(o=>!o.file.includes('bridge')))expect(seen.has(o.file)).toBe(true);
 }
});
