import { afterEach, expect, it, vi } from 'vitest';
import { drawPhilipsStadion } from '../../src/ui/philips-stadion-scene';
import { drawScenery } from '../../src/ui/scenery';
import { sceneryTravelOffset } from '../../src/ui/scenery-627';

afterEach(() => vi.unstubAllGlobals());

it('tekent gras, tribunes en bestaand PSV-publiek op vaste ankers; alle bewegende lagen lopen naar rechts bij linksrijdende Sprint 8-renners', () => {
  let loaded = true;
  class ReadyImage {
    src = '';
    get complete() { return loaded; }
    naturalWidth = 1600;
    get naturalHeight() { return this.src.includes('stadion-buildings') ? 272 : this.src.includes('stadion-skyline') ? 503 : 533; }
  }
  vi.stubGlobal('Image',ReadyImage);
  type Call = {src:string; x:number; y:number; w:number; h:number};
  const calls:Call[] = [];
  const g = {
    save(){},restore(){},beginPath(){},rect(){},clip(){},fillRect(){},
    drawImage(im:ReadyImage,_sx:number,_sy:number,_sw:number,_sh:number,x:number,y:number,w:number,h:number) { calls.push({src:im.src,x,y,w,h}); },
  } as unknown as CanvasRenderingContext2D;
  const top=310,bottom=560;
  expect(drawPhilipsStadion(g,1280,720,top,bottom,-20,true)).toBe(true);
  const layer = (name:string) => calls.filter(c=>c.src.includes(name));
  const at = (name:string,x:number) => expect(layer(name).some(c=>Math.abs(c.x-x)<1e-8)).toBe(true);
  at('eindhoven-sky',0);
  at('stadion-skyline',20*.72);
  at('stadion-buildings-01',20*.75);
  at('stadion-sidewalk',20*.86);
  at('psv-crowd-01',20*.86);
  at('stadion-road',20);
  expect(layer('stadion-buildings-02').length).toBeGreaterThan(0);
  expect(layer('stadion-road').every(c=>c.y===top && c.h===bottom-top)).toBe(true);
  expect(layer('psv-crowd').length).toBeGreaterThan(0);
  expect(layer('psv-crowd').every(c=>Math.abs(c.h-top*.42)<1e-8 && Math.abs(c.y+c.h-(top+(bottom-top)*.28))<1e-8)).toBe(true);
  expect(layer('psv-crowd').every(c=>c.y+c.h<top+(bottom-top)*.38)).toBe(true);
  // The image grows uniformly upwards from the existing ground anchor.
  const cropSizes:Record<string,readonly [number,number]> = { '01':[1596,533], '02':[1598,528], '03':[1597,528] };
  for(const c of layer('psv-crowd')) {
    const [sw,sh] = cropSizes[c.src.match(/psv-crowd-(\d+)/)![1]!]!;
    expect((c.w-.5)/c.h).toBeCloseTo(sw/sh,8);
  }
  expect(layer('vice-city').length).toBe(0);
  for(const [w,h] of [[390,844],[844,390],[1280,720]] as const) {
    calls.length=0; expect(drawPhilipsStadion(g,w,h,h*.43,h*.77,-10000,true)).toBe(true);
    expect(layer('stadion-road').length).toBeGreaterThan(0);
    expect(layer('psv-crowd').length).toBeGreaterThan(0);
    expect(layer('psv-crowd').every(c=>Math.abs(c.h-h*.43*.42)<1e-8 && Math.abs(c.y+c.h-(h*.43+(h*.77-h*.43)*.28))<1e-8)).toBe(true);
  }
  // All games share the same parallax; only Sprint 8 requests the fans.
  for (const game of ['sprint8','ftp-test','route','speed','achtervolging'] as const) {
    calls.length=0;
    expect(drawScenery(g,1280,720,top,bottom,sceneryTravelOffset(game,20),game==='sprint8','philips-stadion')).toBe(true);
    const sign = ['route','speed','achtervolging','ftp-test'].includes(game) ? -1 : 1;
    at('stadion-skyline',sign*20*.72);
    at('stadion-buildings-01',sign*20*.75);
    at('stadion-sidewalk',sign*20*.86);
    if(game==='sprint8')at('psv-crowd-01',sign*20*.86);
    at('stadion-road',sign*20);
    expect(layer('psv-crowd').length>0).toBe(game==='sprint8');
  }
  calls.length=0;expect(drawPhilipsStadion(g,1280,720,top,bottom,20,false)).toBe(true);
  expect(layer('psv-crowd').length).toBe(0);
  loaded=false;calls.length=0;
  expect(drawPhilipsStadion(g,1280,720,top,bottom,0,true)).toBe(true);
  expect(calls).toHaveLength(0); // grass-coloured loading fallback, no other scene
});
