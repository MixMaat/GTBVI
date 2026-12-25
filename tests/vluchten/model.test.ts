import {describe,it,expect} from 'vitest';
import {nieuweStatus,stap,energiePerSeconde,activeerHulpmiddel,trainerInstelling,snelheidKmh,basisPolitieSnelheid,sterMomenten,survivalBonus,type Instellingen} from '../../src/games/vluchten/model';
const settings:Instellingen={ftp:200,kg:75,mode:'sim',moeilijkheid:'normaal'};
const input={power:200,cadence:90,speedKmh:30};
describe('Vluchten',()=>{
 it('30 seconden zonder energie',()=>{const s=nieuweStatus();for(let i=0;i<60;i++)stap(s,.5,input,settings);expect(s.fase).toBe('achtervolging');expect(s.energy).toBe(0);expect(s.policeEnergy).toBeGreaterThanOrEqual(50);});
 it('energie groeit lineair met vermogen ten opzichte van FTP',()=>{expect([0,100,150,200,250,300].map(p=>energiePerSeconde(p,200))).toEqual([0,.5,.75,1,1.25,1.5]); expect(energiePerSeconde(-20,200)).toBe(0); expect(energiePerSeconde(NaN,200)).toBe(0);});
 it('energie is onafhankelijk van cadans en begrensd op 100',()=>{const a=nieuweStatus(), b=nieuweStatus(); a.fase=b.fase='achtervolging'; a.gapM=b.gapM=10000; for(let i=0;i<100;i++){stap(a,.5,input,settings);stap(b,.5,{...input,cadence:60},settings);} expect(a.energy).toBe(50); expect(b.energy).toBe(50); for(let i=0;i<120;i++)stap(a,.5,input,settings); expect(a.energy).toBe(100);});
 it('snelheid onafhankelijk van trainer',()=>{expect(snelheidKmh(input,200)).toBe(36);expect(snelheidKmh({...input,speedKmh:80},200)).toBe(36);expect(snelheidKmh({...input,cadence:30},200)).toBeCloseTo(30.6);});
 it('50 energie, aparte rollen, cooldown',()=>{const s=nieuweStatus();s.fase='achtervolging';s.energy=100;s.policeEnergy=50;expect(activeerHulpmiddel(s,'adrenaline')).toBe(true);expect(s.energy).toBe(50);expect(activeerHulpmiddel(s,'rookbom')).toBe(false);expect(activeerHulpmiddel(s,'sirene')).toBe(true);for(let i=0;i<30;i++)stap(s,.5,input,settings);expect(s.cooldown).toBe(10);expect(activeerHulpmiddel(s,'rookbom')).toBe(false);for(let i=0;i<20;i++)stap(s,.5,input,settings);expect(activeerHulpmiddel(s,'rookbom')).toBe(true);});
 it('SIM-effect geleidelijk en ERG onafhankelijk van power-ups',()=>{const s=nieuweStatus();s.fase='achtervolging';s.energy=50;activeerHulpmiddel(s,'adrenaline');for(let i=0;i<6;i++)stap(s,.5,input,settings);expect(trainerInstelling(s,settings).value).toBe(-1.5);expect(trainerInstelling(s,{...settings,mode:'erg'}).value).toBe(120);s.gear=13;expect(trainerInstelling(s,settings).value).toBeCloseTo(-1.15);});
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
    for (const [moeilijkheid, interval] of [['rustig',480],['normaal',360],['uitdagend',240]] as const) {
      const s = nieuweStatus(); s.fase = 'achtervolging'; s.stars = 1; s.gapM = 10000;
      const cfg = {...settings, moeilijkheid};
      for (let i = 0; i < interval * 2 - 1; i++) stap(s, .5, input, cfg);
      expect(s.stars).toBe(1);
      const out = stap(s, .5, input, cfg);
      expect(s.stars).toBe(2);
      expect(out.events).toContainEqual({kind:'ster', sterren:2});
    }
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

 describe('6.16d power-ups',()=>{
 it('rookbom pauzeert escalatie 15 seconden maar niet de speeltijd',()=>{
  const s=nieuweStatus(); s.fase='achtervolging'; s.stars=1; s.gapM=10000; s.energy=50; s.policeEnergy=0; s.chaseElapsed=s.starProgress=359;
  expect(activeerHulpmiddel(s,'rookbom')).toBe(true);
  for(let i=0;i<30;i++) stap(s,.5,input,settings);
  expect(s.chaseElapsed).toBe(374); expect(s.starProgress).toBe(359); expect(s.stars).toBe(1); expect(s.cooldown).toBe(10);
  stap(s,.5,input,settings); stap(s,.5,input,settings); expect(s.stars).toBe(2);
 });
 it('effecten wijzigen snelheid onafhankelijk van voorsprong',()=>{
  for(const [id,player,police] of [['adrenaline',41.4,24],['rookbom',36,19],['sirene',36,29],['wegversperring',30.6,24]] as const){
   const s=nieuweStatus(); s.fase='achtervolging'; s.stars=1; s.energy=50; s.gapM=1000;
   expect(activeerHulpmiddel(s,id)).toBe(true); stap(s,.5,input,settings);
   expect(s.playerSpeedKmh).toBeCloseTo(player); expect(s.policeSpeedKmh).toBeCloseTo(police);
  }
 });
 it('rookbom verlengt de vaste speelduur niet',()=>{
  const s=nieuweStatus(); s.fase='achtervolging'; s.stars=6; s.gapM=10000; s.energy=50; s.chaseElapsed=s.starProgress=299;
  activeerHulpmiddel(s,'rookbom'); stap(s,.5,input,{...settings,duur:300}); stap(s,.5,input,{...settings,duur:300}); expect(s.fase).toBe('ontsnapt');
 });
 });

 describe('ERG sterrenprofiel',()=>{
 const erg:Instellingen={...settings,mode:'erg'};
 it('warmup en zes sterren, geleidelijke overgang zonder extra Survival-belasting',()=>{
  const s=nieuweStatus(); expect(trainerInstelling(s,erg).value).toBe(120);
  s.fase='achtervolging'; s.gapM=100000;
  for(let star=1;star<=6;star++){
   s.stars=star; const before=trainerInstelling(s,erg).value;
   stap(s,.5,input,erg); expect(trainerInstelling(s,erg).value-before).toBeLessThanOrEqual(1);
   for(let i=0;i<24;i++)stap(s,.5,input,erg);
   expect(trainerInstelling(s,erg).value).toBe(100+20*star);
  }
  s.starProgress=3600; stap(s,.5,input,erg); expect(trainerInstelling(s,erg).value).toBe(220);
 });
 it('begrenzing en herstelvermogen na afloop',()=>{
  const s=nieuweStatus(); s.ergTargetFtp=1.1;
  expect(trainerInstelling(s,{...erg,ftp:600}).value).toBe(600);
  expect(trainerInstelling(s,{...erg,ftp:50}).value).toBe(55);
  for(const fase of ['gepakt','ontsnapt'] as const){s.fase=fase;expect(trainerInstelling(s,erg).value).toBe(100);}
 });
});
