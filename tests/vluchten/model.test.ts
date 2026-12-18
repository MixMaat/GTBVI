import {describe,it,expect} from 'vitest';
import {nieuweStatus,stap,energiePerSeconde,activeerHulpmiddel,trainerInstelling,snelheidKmh,type Instellingen} from '../../src/games/vluchten/model';
const settings:Instellingen={ftp:200,kg:75,mode:'sim',moeilijkheid:'normaal'};
const input={power:200,cadence:90,speedKmh:30};
describe('Vluchten',()=>{
 it('30 seconden zonder energie',()=>{const s=nieuweStatus();for(let i=0;i<60;i++)stap(s,.5,input,settings);expect(s.fase).toBe('achtervolging');expect(s.energy).toBe(0);expect(s.policeEnergy).toBe(0);});
 it('energiegrenzen',()=>{expect([80,100,140,180,220,260].map(p=>energiePerSeconde(p,200))).toEqual([0,.25,.5,1,1.5,2]);});
 it('snelheid onafhankelijk van trainer',()=>{expect(snelheidKmh(input,200)).toBe(36);expect(snelheidKmh({...input,cadence:30,speedKmh:80},200)).toBe(36);});
 it('50 energie, aparte rollen, cooldown',()=>{const s=nieuweStatus();s.fase='achtervolging';s.energy=100;s.policeEnergy=50;expect(activeerHulpmiddel(s,'adrenaline')).toBe(true);expect(s.energy).toBe(50);expect(activeerHulpmiddel(s,'rookbom')).toBe(false);expect(activeerHulpmiddel(s,'sirene')).toBe(true);for(let i=0;i<30;i++)stap(s,.5,input,settings);expect(s.cooldown).toBe(10);expect(activeerHulpmiddel(s,'rookbom')).toBe(false);for(let i=0;i<20;i++)stap(s,.5,input,settings);expect(activeerHulpmiddel(s,'rookbom')).toBe(true);});
 it('weerstand geleidelijk en ERG onveranderd',()=>{const s=nieuweStatus();s.fase='achtervolging';s.energy=50;activeerHulpmiddel(s,'adrenaline');for(let i=0;i<6;i++)stap(s,.5,input,settings);expect(trainerInstelling(s,settings).value).toBe(-1.5);expect(trainerInstelling(s,{...settings,mode:'erg'}).value).toBe(130);s.gear=13;expect(trainerInstelling(s,settings).value).toBeCloseTo(-1.15);});
 it('ontsnappen na gekozen duur',()=>{const s=nieuweStatus();for(let i=0;i<660;i++)stap(s,.5,input,{...settings,duur:300});expect(s.fase).toBe('ontsnapt');});
 it('gepakt bij inhalen',()=>{const s=nieuweStatus();s.fase='achtervolging';s.gapM=.01;s.stars=6;expect(stap(s,.5,{...input,power:100},settings).done).toBe(true);expect(s.fase).toBe('gepakt');});
});

describe('Vluchten statistieken en vermogensvenster',()=>{
 it('gebruikt exact de laatste drie seconden',()=>{
  const s=nieuweStatus();
  for(let i=0;i<6;i++)stap(s,.5,{...input,power:100},settings);
  for(let i=0;i<2;i++)stap(s,.5,{...input,power:400},settings);
  expect(s.filteredPower).toBeCloseTo(200);
  for(let i=0;i<4;i++)stap(s,.5,{...input,power:400},settings);
  expect(s.filteredPower).toBeCloseTo(400);
  expect(s.powerSum/s.elapsed).toBeCloseTo(250);
  expect(s.cadenceSum/s.elapsed).toBeCloseTo(90);
 });
 it('telt alleen succesvolle eigen power-ups',()=>{
  const s=nieuweStatus();s.fase='achtervolging';s.energy=50;s.policeEnergy=50;
  expect(activeerHulpmiddel(s,'rookbom')).toBe(true);
  expect(activeerHulpmiddel(s,'adrenaline')).toBe(false);
  expect(activeerHulpmiddel(s,'sirene')).toBe(true);
  expect(s.usedPowerUps).toBe(1);expect(s.effectSerial).toBe(2);
 });
});
