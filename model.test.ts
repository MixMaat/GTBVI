import {describe,it,expect} from 'vitest';
import {nieuweStatus,stap,energiePerSeconde,activeerHulpmiddel,trainerInstelling,snelheidKmh,type Instellingen} from '../../src/games/vluchten/model';
const settings:Instellingen={ftp:200,kg:75,mode:'sim',moeilijkheid:'normaal'};
const input={power:200,cadence:90,speedKmh:30};
describe('Vluchten',()=>{
 it('30 seconden zonder energie',()=>{const s=nieuweStatus();for(let i=0;i<60;i++)stap(s,.5,input,settings);expect(s.fase).toBe('achtervolging');expect(s.energy).toBe(0);expect(s.policeEnergy).toBeGreaterThanOrEqual(50);});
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


describe('Vluchten-achtervolging en politie-AI', () => {
  it('laat de voorsprong groeien of afnemen op basis van relatieve snelheid', () => {
    const s = nieuweStatus(); s.fase = 'achtervolging'; s.stars = 1; s.gapM = 70;
    const start = s.gapM;
    for (let i = 0; i < 20; i++) stap(s, 0.5, { power: 200, cadence: 90, speedKmh: 36 }, settings);
    expect(s.gapM).toBeGreaterThan(start);
    s.stars = 6; s.gapM = 70; s.strongTime = 0;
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

describe('Vluchten-politiegedrag', () => {
  it('politie blijft doorrijden als de vluchter stopt met trappen', () => {
    const s = nieuweStatus();
    s.fase = 'achtervolging';
    s.stars = 1;
    s.gapM = 70;
    for (let i = 0; i < 20; i++) {
      stap(s, 0.5, { power: 0, cadence: 0, speedKmh: 0 }, settings);
    }
    expect(s.policeSpeedKmh).toBeGreaterThan(0);
    expect(s.gapM).toBeLessThan(70);
  });

  it('hogere sterren verhogen de minimumsnelheid van de politie', () => {
    const rustig = nieuweStatus();
    rustig.fase = 'achtervolging';
    rustig.stars = 1;
    rustig.gapM = 100;
    stap(rustig, 0.5, { power: 0, cadence: 0, speedKmh: 0 }, settings);

    const zwaar = nieuweStatus();
    zwaar.fase = 'achtervolging';
    zwaar.stars = 6;
    zwaar.gapM = 100;
    stap(zwaar, 0.5, { power: 0, cadence: 0, speedKmh: 0 }, settings);

    expect(zwaar.policeSpeedKmh).toBeGreaterThan(rustig.policeSpeedKmh);
  });
});

describe('Vluchten-afstand en sterrentiming', () => {
  it('houdt de werkelijke voorsprong bij boven 140 meter', () => {
    const s = nieuweStatus();
    s.fase = 'achtervolging';
    s.stars = 1;
    s.gapM = 70;
    for (let i = 0; i < 120; i++) {
      stap(s, 0.5, { power: 200, cadence: 90, speedKmh: 36 }, settings);
    }
    expect(s.gapM).toBeGreaterThan(140);
    expect(s.policeNear).toBe(0);
  });

  it('bouwt bij 75% FTP ongeveer één ster per 75 seconden achtervolging op', () => {
    const s = nieuweStatus();
    s.fase = 'achtervolging';
    s.stars = 1;
    s.gapM = 70;
    for (let i = 0; i < 150; i++) {
      stap(s, 0.5, { power: 150, cadence: 90, speedKmh: 25 }, settings);
    }
    expect(s.stars).toBe(2);
    expect(s.starProgress).toBeCloseTo(0, 5);
  });
});

describe('Vluchten-feedback en contextmeldingen', () => {
  it('geeft een melding die past bij een zeer kleine voorsprong', () => {
    const s = nieuweStatus();
    s.fase = 'achtervolging';
    s.chaseElapsed = 18;
    s.nextChatterAt = 18;
    s.gapM = 20;
    const result = stap(s, 0.5, { power: 150, cadence: 90, speedKmh: 25 }, settings);
    expect(result.events).toContainEqual({ kind: 'bericht', tekst: 'Eenheid 912: ik zit direct achter je! We komen eraan!' });
  });

  it('geeft een melding wanneer de vluchter een grote voorsprong heeft', () => {
    const s = nieuweStatus();
    s.fase = 'achtervolging';
    s.chaseElapsed = 18;
    s.nextChatterAt = 18;
    s.gapM = 200;
    const result = stap(s, 0.5, { power: 150, cadence: 90, speedKmh: 25 }, settings);
    expect(result.events).toContainEqual({ kind: 'bericht', tekst: 'Politiecentrale: de verdachte heeft voorlopig afstand genomen. Eenheden blijven zoeken.' });
  });
});
