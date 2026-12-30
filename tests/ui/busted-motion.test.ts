import { describe,it,expect } from 'vitest';
import { bustedFrame,BUSTED_MOTION_S,BUSTED_CUE_S } from '../../src/shared/busted-motion';
import { coastTraffic,type TrafficCar } from '../../src/shared/road-traffic';
import { drawBusted } from '../../src/ui/busted-scene';
import type { RenderContext } from '../../src/types/game';

describe('BUSTED presentatie',()=>{
 it('starts in colour, flashes once, coasts to a stop and holds its final zoom',()=>{
  const a=bustedFrame(0), b=bustedFrame(.09), end=bustedFrame(BUSTED_MOTION_S+.2);
  expect(a.rate).toBe(1);expect(a.gray).toBe(0);expect(a.title).toBe(0);expect(a.zoom).toBe(1);
  expect(b.flash).toBeCloseTo(.48);expect(end.flash).toBe(0);expect(end.rate).toBe(0);
  expect(end.gray).toBe(1);expect(end.title).toBe(1);expect(end.zoom).toBeCloseTo(1.58);
  expect(end).toEqual(bustedFrame(BUSTED_CUE_S+10));
  for(let t=.02;t<=BUSTED_MOTION_S;t+=.02){expect(bustedFrame(t).rate).toBeLessThanOrEqual(bustedFrame(t-.02).rate);}
 });
 it('coasts traffic without mutating its state',()=>{
  const car:TrafficCar={x:5,angle:0,speedKmh:36,desiredKmh:36,kind:'civilianTaxi',bottom:290};
  const cars=coastTraffic([car],.8,20);
  expect(cars[0]?.x).toBeCloseTo(65);expect(car.x).toBe(5);expect(car.angle).toBe(0);
 });
 it('delegates to the cinematic renderer with the rider focus',()=>{
  const calls:number[][]=[];const rc:RenderContext={text(){},circle(){},rect(){},busted(...args){calls.push(args);}};
  drawBusted(rc,720,440,1.3,504,309);expect(calls).toEqual([[720,440,1.3,504,309]]);
 });
});
