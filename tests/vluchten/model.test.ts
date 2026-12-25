import {describe,it,expect} from 'vitest';
import {nieuweStatus,stap,energiePerSeconde,activeerHulpmiddel,trainerInstelling,snelheidKmh,basisPolitieSnelheid,sterMomenten,survivalBonus,type Instellingen} from '../../src/games/vluchten/model';
const settings:Instellingen={ftp:200,kg:75,mode:'sim',moeilijkheid:'normaal'};
const input={power:200,cadence:90,speedKmh:30};
describe('Vluchten',()=>{
 it('30 seconden zonder energie',()=>{const s=nieuweStatus();for(let i=0;i<60;i++)stap(s,.5,input,settings);expect(s.fase).toBe('achtervolging');expect(s.energy).toBe(0);expect(s.policeEnergy).toBeGreaterThanOrEqual(50);});
 it('energiegrenzen',()=>{expect([80,100,140,180,220,260].map(p=>energiePerSeconde(p,200))).toEqual([0,.25,.5,1,1.5,2]);});
 it('snelheid onafhankelijk van trainer',()=>{expect(snelheidKmh(input,200)).toBe(36);expect(snelheidKmh({...input,speedKmh:80},200)).toBe(36);expect(snelheidKmh({...input,cadence:30},200)).toBeCloseTo(30.6);});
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


describe('Vluchten-achtervolging en politie-AI', () => {
  it('laat de voorsprong groeien of afnemen op basis van relatieve snelheid', () => {
    const s = nieuweStatus(); s.fase = 'achtervolging'; s.stars = 1; s.gapM = 70;
    const start = s.gapM;
    for (let i = 0; i < 20; i++) stap(s, 0.5, { power: 200, cadence: 90, speedKmh: 36 }, settings);
    expect(s.gapM).toBeGreaterThan(start);
    s.stars = 6; s.gapM = 70;
    for (let i = 0; i < 20; i++) stap(s, 0.5, { power: 100, cadence: 70, speedKmh: 20 }, settings);
    expect(s.gapM).toBeLessThan(70);
  });
  it('zet politiehulpmiddelen voorspelbaar in en meldt dit', () => {
    const s = nieuweStatus(); s.fase = 'achtervolging'; s.gapM = 100; s.chaseElapsed = 41.8;
    const out = stap(s, 0.5, { power: 200, cadence: 90, speedKmh: 30 }, settings);
    expect(s.activeEffects.some(e => e.id === 'sirene')).toBe(true);
    expect(out.events.some(e => e.kind === 'hulpmiddel' && e.hulpmiddel === 'sirene' && e.actief)).toBe(true);
  });
  it('bouwt sterren op na verloop van achtervolgingstijd', () => {
    const s = nieuweStatus(); s.fase = 'achtervolging'; s.stars = 1; s.gapM = 70;
    for (let i = 0; i < 160; i++) stap(s, 0.5, { power: 150, cadence: 90, speedKmh: 25 }, settings);
    expect(s.stars).toBeGreaterThan(1);
  });
});


describe('Voorsprong zonder kunstmatige bovengrens', () => {
  it('laat de voorsprong boven 140 meter doorgroeien', () => {
    const s = nieuweStatus(); s.fase = 'achtervolging'; s.stars = 1; s.gapM = 139;
    for (let i = 0; i < 40; i++) stap(s, 0.5, { power: 200, cadence: 90, speedKmh: 36 }, settings);
    expect(s.gapM).toBeGreaterThan(140);
  });
});


describe('Voorsprongfeedback',()=>{
 it('markeert een groeiende voorsprong groen via trend 1',()=>{const s=nieuweStatus();s.fase='achtervolging';s.gapM=80;stap(s,.5,{power:200,cadence:90,speedKmh:36},settings);expect(s.gapTrend).toBe(1);});
 it('markeert een kleiner wordende voorsprong rood via trend -1',()=>{const s=nieuweStatus();s.fase='achtervolging';s.stars=6;s.gapM=80;for(let i=0;i<5;i++)stap(s,.5,{power:50,cadence:60,speedKmh:9},settings);expect(s.gapTrend).toBe(-1);});
});

 describe('6.16a onafhankelijke snelheid',()=>{
 it('politie reageert niet op vermogen of voorsprong',()=>{
  const a=nieuweStatus(), b=nieuweStatus(); a.fase=b.fase='achtervolging'; a.stars=b.stars=3; a.gapM=100; b.gapM=900;
  stap(a,.5,{...input,power:100},settings); stap(b,.5,{...input,power:300},settings);
  expect(a.policeSpeedKmh).toBe(30); expect(b.policeSpeedKmh).toBe(30); expect(b.playerSpeedKmh).toBeGreaterThan(a.playerSpeedKmh);
 });
 it('ster, duur en moeilijkheid bepalen de basissnelheid',()=>{expect(basisPolitieSnelheid(6,'normaal')).toBe(39);expect(basisPolitieSnelheid(1,'rustig',300)).toBeCloseTo(22.05);});
 });

 describe('6.16b klokgestuurde escalatie',()=>{
 it('vaste duur bereikt zes sterren op 80 procent',()=>{
  for(const duur of [300,600,900,1200]) {
   const cfg={...settings,duur}; expect(sterMomenten(cfg)).toEqual([.15,.30,.45,.65,.80].map(f=>f*duur));
   const s=nieuweStatus(); for(let i=0;i<(duur+30)*2;i++) stap(s,.5,{...input,power:400},cfg);
   expect(s.fase).toBe('ontsnapt'); expect(s.stars).toBe(6);
  }
 });
 it('hoog vermogen verlaagt sterren niet',()=>{
  const s=nieuweStatus(); s.fase='achtervolging'; s.stars=3; s.gapM=1000;
  for(let i=0;i<80;i++) stap(s,.5,{...input,power:400},settings);
  expect(s.stars).toBe(3);
 });
 it('survival bereikt zes sterren na 40, 30 of 20 minuten',()=>{
  for(const [moeilijkheid,interval] of [['rustig',480],['normaal',360],['uitdagend',240]] as const) {
   const cfg={...settings,moeilijkheid}; expect(sterMomenten(cfg)).toEqual([1,2,3,4,5].map(n=>n*interval));
   expect(survivalBonus(5*interval,cfg)).toBe(0); expect(survivalBonus(6*interval,cfg)).toBe(3);
  }
 });
 it('survival versnelt na zes sterren onafhankelijk van afstand',()=>{
  expect(survivalBonus(1800,settings)).toBe(0); expect(survivalBonus(2160,settings)).toBe(3);
  expect(survivalBonus(900,{...settings,duur:900})).toBe(0);
  const s=nieuweStatus(); for(let i=0;i<28800 && s.fase!=='gepakt';i++) stap(s,.5,{...input,power:300},settings);
  expect(s.fase).toBe('gepakt'); expect(s.maxStars).toBe(6);
 });
 });
