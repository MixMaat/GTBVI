// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { newTraffic, stepTraffic, trafficWidth, coastTraffic } from '../../src/shared/road-traffic';
import { showRecentDialogue } from '../../src/ui/recent-dialogue';

describe('cosmetic road traffic', () => {
  it('keeps police rare and alternates their lights', () => {
    const state = newTraffic();
    const services: Array<[number, string, boolean | undefined]> = [];
    for (let i=1; i<=96; i++) {
      state.cars=[]; state.wait=0;
      stepTraffic(state,.1,0,2,()=>.5);
      const car=state.cars[0]!;
      expect(state.serial).toBe(i);
      expect(car.x).toBe(-trafficWidth(car)/2);
      if (car.service) services.push([i,car.service,car.lights]);
    }
    expect(services).toEqual([[12,'car',true],[24,'car',false],[36,'car',true],[48,'bearcat',true],[60,'car',true],[72,'car',false],[84,'car',true],[96,'bearcat',false]]);
  });
  it('advances service lights during visual coasting without mutating state', () => {
    const state=newTraffic(); state.serial=11; state.wait=0;
    stepTraffic(state,.1,0,2,()=>.5);
    const car=state.cars[0]!;
    const next=coastTraffic(state.cars,.5,20)[0]!;
    expect(next.age).toBe(.5); expect(car.age).toBe(0); expect(next.x).toBeGreaterThan(car.x);
  });
});
describe('recent dialogue', () => {
  it('keeps the previous and current distinct message, without duplicating HUD updates', () => {
    const el=document.createElement('div'); el.textContent='Een';
    showRecentDialogue(el,'Twee'); showRecentDialogue(el,'Twee'); showRecentDialogue(el,'Drie');
    expect(Array.from(el.children).map(x=>x.textContent)).toEqual(['Twee','Drie']);
    showRecentDialogue(el,''); expect(el.children.length).toBe(0);
    showRecentDialogue(el,'Vier'); expect(el.children.length).toBe(1);
  });
});
