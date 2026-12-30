import { describe, expect, it, vi } from 'vitest';
import type { RenderContext } from '../../src/types/game';
import { achtervolgingsIntensiteit, nieuweStatus } from '../../src/games/vluchten/model';
import { tekenVluchten } from '../../src/games/vluchten/render';

describe('Vluchten-weergave', () => {
  it('bouwt de sirenedruk op met afstand en sterren, uitsluitend tijdens de achtervolging', () => {
    const s = nieuweStatus();
    expect(achtervolgingsIntensiteit(s)).toBe(0);
    s.fase = 'achtervolging'; s.stars = 1;
    const basis = achtervolgingsIntensiteit(s);
    s.policeNear = .8; const dichtbij = achtervolgingsIntensiteit(s);
    expect(dichtbij).toBeGreaterThan(basis);
    s.stars = 6; expect(achtervolgingsIntensiteit(s)).toBeGreaterThan(dichtbij);
    s.fase = 'gepakt'; expect(achtervolgingsIntensiteit(s)).toBe(0);
  });
  it('tekent de vluchter in de zichtbare voorgrond zonder verhaaltekst over het decor', () => {
    const icons: Array<[string, number, number, number]> = [];
    const circles: Array<[number, number, number, string]> = [];
    const texts: Array<[string, number, number]> = [];
    const rc: RenderContext = {
      text: (value, x, y) => texts.push([value, x, y]),
      circle: (x, y, r, color) => circles.push([x, y, r, color]),
      rect: vi.fn(),
      emoji: (value, x, y, size) => icons.push([value, x, y, size]),
      gradientRect: vi.fn(),
      polygon: vi.fn(),
      line: vi.fn(),
    };
    const status = nieuweStatus();
    status.message = 'Je hebt net in Vice City een supermarkt overvallen.';
    status.messageRemaining = 5;

    status.stars = 2;
    status.gapM = 30;
    tekenVluchten(rc, status);

    expect(icons).toContainEqual(['🚴', 504, 320, 76]);
    expect(icons.some(([value]) => value === '🚲')).toBe(true);
    expect(texts.map(([value]) => value).join(' ')).not.toContain('supermarkt overvallen');
  });
});


describe('Vluchten politieopstelling en winkelintro', () => {
  it('tekent winkel, omstanders en naar rechts gerichte winkelier in openingsfase', () => {
    const sprites: Array<[string, number, number, number, boolean | undefined]> = [];
    const rc: RenderContext = { text: vi.fn(), circle: vi.fn(), rect: vi.fn(), emoji: vi.fn(), gradientRect: vi.fn(), polygon: vi.fn(), line: vi.fn(), sprite: (id, x, bottom, height, left) => { sprites.push([id, x, bottom, height, left]); return true; } };
    const s = nieuweStatus(); s.elapsed = 1; tekenVluchten(rc, s);
    expect(sprites.some(([id]) => id === 'shopBuilding')).toBe(true);
    expect(sprites.some(([id, , , , left]) => id === 'shopkeeper' && left === false)).toBe(true);
    expect(sprites.some(([id]) => id === 'shopCaller')).toBe(true);
  });
  it('tekent bij zes sterren twee politiefietsers, drie autos en helikopter', () => {
    const sprites: string[] = [];
    const rc: RenderContext = { text: vi.fn(), circle: vi.fn(), rect: vi.fn(), emoji: vi.fn(), gradientRect: vi.fn(), polygon: vi.fn(), line: vi.fn(), sprite: (id) => { sprites.push(id); return true; } };
    const s = nieuweStatus(); s.elapsed = 20; s.fase = 'achtervolging'; s.stars = 6; s.gapM = 80; tekenVluchten(rc, s);
    expect(sprites.filter(id => id === 'police')).toHaveLength(1);
    expect(sprites).toContain('police-dsi');
    expect(sprites.filter(id => id === 'car')).toHaveLength(2);
    expect(sprites.at(-1)).toBe('bearcat');
    expect(sprites).toContain('helicopter');
  });
});


describe('Vluchten presentatiecorrecties',()=>{
 it('plaatst winkel en omstanders compact boven de weg en schuift ze naar links uit beeld',()=>{const sprites:Array<[string,number,number,number,boolean|undefined]>=[];const rc:RenderContext={text:vi.fn(),circle:vi.fn(),rect:vi.fn(),emoji:vi.fn(),gradientRect:vi.fn(),polygon:vi.fn(),line:vi.fn(),sprite:(id,x,y,h,left)=>{sprites.push([id,x,y,h,left]);return true;}};const s=nieuweStatus();s.elapsed=1;tekenVluchten(rc,s);const building=sprites.find(x=>x[0]==='shopBuilding')!;expect(building[2]).toBe(246);expect(building[3]).toBe(145);const caller=sprites.find(x=>x[0]==='shopCaller')!;s.elapsed=4;s.distanceM=20;const later:Array<[string,number,number,number,boolean|undefined]>=[];tekenVluchten({...rc,sprite:(id,x,y,h,left)=>{later.push([id,x,y,h,left]);return true;}},s);expect(later.find(x=>x[0]==='shopCaller')![1]).toBeLessThan(caller[1]);});
 it('tekent busted overlay en behoudt zessterren politieopstelling',()=>{const texts:string[]=[];const ids:string[]=[];const rc:RenderContext={text:(v)=>texts.push(v),circle:vi.fn(),rect:vi.fn(),emoji:vi.fn(),gradientRect:vi.fn(),polygon:vi.fn(),line:vi.fn(),sprite:(id)=>{ids.push(id);return true;}};const s=nieuweStatus();s.elapsed=40;s.fase='gepakt';s.stars=6;s.gapM=0;tekenVluchten(rc,s);expect(texts).toContain('BUSTED!');expect(ids.filter(x=>x==='car')).toHaveLength(2);expect(ids).toContain('bearcat');});
});

it('verplaatst de openingssprites direct met de weg en niet met de klok', () => {
  const s = nieuweStatus();
  const frame = () => {
    const positions = new Map<string, number>();
    let road = 0;
    tekenVluchten({text:vi.fn(),circle:vi.fn(),rect:vi.fn(),
      scenery:(_w,_h,_top,_bottom,offset)=>{road=offset;return true;},
      sprite:(id,x)=>{positions.set(id,x);return true;}},s);
    return {positions,road};
  };
  const a=frame(); s.elapsed=1; s.distanceM=10; const b=frame();
  for(const id of ['shopBuilding','shopWoman','shopkeeper','shopWitness','shopCaller','shopLoot']) {
    expect(b.positions.get(id)!-a.positions.get(id)!).toBe(-(b.road-a.road));
  }
  s.elapsed=5; expect(frame().positions.get('shopBuilding')).toBe(b.positions.get('shopBuilding'));
  s.distanceM=180; expect(frame().positions.has('shopBuilding')).toBe(false);
});

it('toont tijdens aftellen het decor zonder vluchter', () => {
  const ids: string[] = [];
  const rc: RenderContext = {text:vi.fn(),circle:vi.fn(),rect:vi.fn(),sprite:(id)=>{ids.push(id);return true;}};
  tekenVluchten(rc, nieuweStatus(), true);
  expect(ids).toContain('shopBuilding');
  expect(ids).not.toContain('fugitive');
});
it('toont bij inrekening uitsluitend de gecentreerde BUSTED-tekst', () => {
  const text = vi.fn();
  const s = nieuweStatus(); s.fase = 'gepakt'; s.elapsed = 40;
  tekenVluchten({text,circle:vi.fn(),rect:vi.fn()},s);
  expect(text).toHaveBeenCalledWith('BUSTED!',360,232,44,'center');
  expect(text.mock.calls.some(c=>String(c[0]).includes('AANGEHOUDEN'))).toBe(false);
});

 it('laat politie met de afstand mee bewegen en verdwijnen bij 500 m', () => {
  const s = nieuweStatus(); s.fase = 'achtervolging'; s.stars = 1;
  const x = (gap: number) => {
    s.gapM = gap; const positions: number[] = [];
    tekenVluchten({text:vi.fn(),circle:vi.fn(),rect:vi.fn(),sprite:(id,x)=>{if(id==='police')positions.push(x);return true;}},s);
    return positions[0];
  };
  expect(x(0)).toBeCloseTo(504); expect(x(100)).toBeLessThan(x(0)!);
  expect(x(500)).toBeUndefined();
 });
 it('animeert toetreden en vertrekken van eenheden op de spelklok', () => {
  const s = nieuweStatus(); s.fase='achtervolging'; s.stars=3; s.gapM=30;
  s.unitTransitions[3]={at:10,from:0,to:1};
  const x = (t:number) => { s.elapsed=t; const positions:number[]=[];
    tekenVluchten({text:vi.fn(),circle:vi.fn(),rect:vi.fn(),sprite:(id,x)=>{if(id==='car')positions.push(x);return true;}},s); return positions[0]; };
  expect(x(10)).toBeUndefined(); expect(x(12.5)).toBeLessThan(x(15)!);
  s.stars=2; s.unitTransitions[3]={at:15,from:1,to:0};
  expect(x(17.5)).toBeLessThan(x(15)!); expect(x(20)).toBeUndefined();
 });


it('tekent politie op de voorste weghelft voor de vluchter bij inrekening', () => {
  const ids: string[] = [];
  const s = nieuweStatus(); s.fase = 'gepakt'; s.stars = 6; s.gapM = 0; s.elapsed = 40;
  tekenVluchten({text:vi.fn(),circle:vi.fn(),rect:vi.fn(),sprite:(id)=>{ids.push(id);return true;}},s);
  const rider = ids.indexOf('fugitive');
  expect(rider).toBeGreaterThan(-1);
  expect(ids.slice(0,rider).filter(id=>id==='police-dsi')).toHaveLength(1);
  expect(ids.slice(rider+1).filter(id=>id==='police')).toHaveLength(1);
  expect(ids.slice(rider+1).filter(id=>id==='car'||id==='bearcat')).toHaveLength(3);
});

it('tekent ook de eerste politiefietser voor de vluchter in de emoji-fallback', () => {
  const ids: string[] = [];
  const s = nieuweStatus(); s.fase = 'achtervolging'; s.stars = 1; s.gapM = 0;
  tekenVluchten({text:vi.fn(),circle:vi.fn(),rect:vi.fn(),emoji:(id)=>{ids.push(id);}},s);
  expect(ids).toEqual(['🚴','🚲']);
});

it('tekent alle auto-onderdelen na beide fietsers en de vluchter', () => {
  const ids: string[] = [];
  const s = nieuweStatus(); s.fase = 'achtervolging'; s.stars = 6; s.gapM = 3; s.elapsed = 40;
  tekenVluchten({text:vi.fn(),circle:vi.fn(),rect:vi.fn(),sprite:(id)=>{ids.push(id);return true;}},s);
  expect(ids.indexOf('car')).toBeGreaterThan(ids.lastIndexOf('police'));
  expect(ids.indexOf('car')).toBeGreaterThan(ids.indexOf('fugitive'));
});

it('houdt de randgloed zichtbaar en laat deze bij zes sterren en kleine afstand overlappen', () => {
  const s = nieuweStatus(); s.fase = 'achtervolging'; s.stars = 1; s.gapM = 250;
  const rect = vi.fn();
  const frame = () => { rect.mockClear(); tekenVluchten({text:vi.fn(),circle:vi.fn(),rect,scenery:()=>true},s); return rect.mock.calls.filter(c=>String(c[4]).startsWith('rgba(255,0,65,')); };
  const low = frame(); expect(low).toHaveLength(32);
  const first = low[0];
  if (!first) throw new Error('Eerste gloedlaag ontbreekt');
  const alpha = String(first[4]).split(',')[3];
  if (alpha === undefined) throw new Error('Alfawaarde van gloed ontbreekt');
  expect(Number(alpha.replace(')',''))).toBeGreaterThan(.1);
  s.stars = 6; s.gapM = 3;
  const high = frame(); expect(high).toHaveLength(32);
  const last = high[31];
  if (!last) throw new Error('Laatste gloedlaag ontbreekt');
  expect(last[0]+last[2]).toBeGreaterThan(360);
  s.fase = 'gepakt'; expect(frame()).toHaveLength(0);
});

it('laat bij ESCAPED politie rechts vertrekken zonder sterren of alarmgloed', () => {
  const s = nieuweStatus(); s.fase='ontsnapt'; s.stars=6; s.gapM=0; s.elapsed=40;
  const frame=(progress:number)=>{
    const positions:number[]=[]; const polygon=vi.fn(); const rect=vi.fn(); const text=vi.fn();
    tekenVluchten({text,rect,polygon,circle:vi.fn(),scenery:()=>true,sprite:(id,x)=>{if(id==='police'||id==='car'||id==='helicopter')positions.push(x);return true;}},s,false,[],progress);
    expect(polygon).not.toHaveBeenCalled(); expect(rect.mock.calls.some(c=>String(c[4]).startsWith('rgba(255,0,65,'))).toBe(false);
    expect(text).toHaveBeenCalledWith('ESCAPED!',360,90,44,'center'); return positions;
  };
  expect(frame(0).length).toBeGreaterThan(0); expect(frame(.2)[0]).toBeGreaterThan(frame(0)[0]!); expect(frame(1)).toHaveLength(0);
});

it('toont 30 seconden warming-up buiten de spelduur en daarna de resterende tijd',()=>{
 const s=nieuweStatus(),text=vi.fn();const rc:RenderContext={text,rect:vi.fn(),circle:vi.fn()};
 tekenVluchten(rc,s,false,[],0,false,300);
 expect(text).toHaveBeenCalledWith('De achtervolging begint over 30 s',360,68,16,'center');
 expect(text).toHaveBeenCalledWith('Doel: 5 min ontsnappen · warming-up telt niet mee',360,85,11,'center');
 s.elapsed=22.2;text.mockClear();tekenVluchten(rc,s,false,[],0,false,300);expect(text).toHaveBeenCalledWith('De achtervolging begint over 8 s',360,68,16,'center');
 s.fase='achtervolging';s.chaseElapsed=12;text.mockClear();tekenVluchten(rc,s,false,[],0,false,300);expect(text).toHaveBeenCalledWith('Nog 4:48 ontsnappen',360,68,16,'center');
});

// The basic canvas scenery must scroll left as well while assets load.
it('verplaatst ook de fallback-stad en weg naar links, voor Vluchten en FTP', () => {
  for (const training of [false, true]) {
    const s = nieuweStatus();
    const frame = () => {
      const buildings: number[] = [], stripes: number[] = [];
      tekenVluchten({text:vi.fn(),circle:vi.fn(),rect:(x,_y,_w,_h,color)=>{
        if(color==='#100b27') buildings.push(x);
        if(color==='#ffe6ad') stripes.push(x);
      }},s,false,[],0,training);
      return {buildings,stripes};
    };
    const a=frame(); s.distanceM=2; const b=frame();
    expect(b.buildings[0]).toBeCloseTo(a.buildings[0]!-3.6);
    expect(a.stripes).toContain(100);
    expect(b.stripes).toContain(90);
  }
});
