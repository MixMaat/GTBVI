import { describe, it, expect } from 'vitest';
import { nieuweStatus, stap, type Instellingen } from '../../src/games/vluchten/model';
import { tekenVluchten } from '../../src/games/vluchten/render';
import { policeArrival, policeLine, policeNames, policeLines } from '../../src/shared/police-dialogue';
import { precisionTraffic } from '../../src/shared/precision-traffic';
import type { RenderContext } from '../../src/types/game';

const cfg: Instellingen = { ftp:200, kg:75, duur:300, mode:'sim', moeilijkheid:'normaal' };
const rc = (draw: NonNullable<RenderContext['sprite']>): RenderContext => ({sprite:draw,rect(){},circle(){},text(){}});

describe('grafische update', () => {
  it('gebruikt de juiste nieuwe eenheid vanaf de bedoelde ster, Bearcat vooraan', () => {
    const s = nieuweStatus(); s.fase='achtervolging'; s.elapsed=55; s.gapM=3;
    for (let level=1;level<=6;level++) {
      s.stars=level;
      const sprites: Array<{id:string; x:number; bottom:number; left:boolean|undefined}> = [];
      tekenVluchten(rc((id,x,bottom,_h,left)=>{sprites.push({id,x,bottom,left});return true;}),s);
      expect(sprites.some(v=>v.id==='police-dsi')).toBe(level>=2);
      expect(sprites.some(v=>v.id==='bearcat')).toBe(level===6);
      if(level===6) {
        expect(sprites.at(-1)?.id).toBe('bearcat');
        const bear=sprites.find(v=>v.id==='bearcat')!, car=sprites.find(v=>v.id==='car')!;
        expect(bear.bottom).toBeGreaterThan(car.bottom-5);
        expect(bear.x).toBeLessThan(car.x); expect(bear.left).toBe(false);
      }
    }
  });
  it('precisieverkeer rijdt naar links op de verre weghelft', () => {
    const t=precisionTraffic();
    const cars: Array<[number,number,boolean|undefined]> = [];
    const draw=rc((_id,x,y,_h,left)=>{cars.push([x,y,left]);return true;});
    t.step(2,0); t.step(.5,5); t.draw(draw);
    expect(cars.length).toBeGreaterThan(0);
    const first=cars[0]!; cars.length=0; t.step(.5,5); t.draw(draw);
    expect(cars[0]![0]).toBeLessThan(first[0]); expect(first[1]).toBeLessThan(155); expect(first[2]).toBe(true);
  });
  it('eenheden spreken alleen nadat hun ster is bereikt', () => {
    for(let stars=1;stars<=6;stars++) for(let turn=0;turn<20;turn++) {
      expect(policeNames.slice(0,stars)).toContain(policeLine('opening',stars,turn).split(':')[0]);
    }
    expect(policeArrival.map(v=>v.split(':')[0])).toEqual([...policeNames]);
  });
  it('stergebeurtenis krijgt prioriteit, daarna reageert radio op het vermogen', () => {
    const s=nieuweStatus(); s.fase='achtervolging'; s.stars=1; s.elapsed=100; s.starProgress=44.9; s.chaseElapsed=44.9; s.gapM=90; s.storyIndex=9;
    const e=stap(s,.5,{power:200,cadence:90,speedKmh:36},cfg);
    expect(e.events).toContainEqual({kind:'bericht',tekst:policeArrival[1]});
    s.chatterPower=100; s.chatterCadence=90; s.messageRemaining=0; s.nextChatterAt=0;
    stap(s,.5,{power:240,cadence:90,speedKmh:40},cfg);
    expect(policeLines.powerUp).toContain(s.message);
  });
});

it('houdt de Bearcat boven de onderrand van de weg gedurende de hele bobcyclus',()=>{
 const s=nieuweStatus();s.stars=6;s.gapM=3;
 for(const phase of ['achtervolging','gepakt','ontsnapt'] as const){
  s.fase=phase;
  for(let i=0;i<80;i++){
   s.elapsed=40+i*.05;
   const sprites:{id:string;bottom:number;h:number}[]=[];
   tekenVluchten(rc((id,_x,bottom,h)=>{sprites.push({id,bottom,h});return true;}),s);
   const bear=sprites.find(v=>v.id==='bearcat')!;
   expect(bear).toBeDefined();
   // Conservative tyre radius: half the full 296 px wheel canvas, scaled to sprite height.
   expect(bear.bottom+(148-140)*bear.h/606).toBeLessThanOrEqual(366);
   expect(sprites.at(-1)?.id).toBe('bearcat');
  }
 }
});
