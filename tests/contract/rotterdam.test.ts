import { afterEach, describe, expect, it, vi } from 'vitest';
import { sceneryOptions, sceneryTravelOffset, validScenery, type SceneryGame } from '../../src/ui/scenery-627';
import { drawRotterdam } from '../../src/ui/rotterdam-scene';
import { drawDeKuip } from '../../src/ui/philips-stadion-scene';
import { trainingLocations } from '../../src/ui/training-scene';
import { roadTrafficAllowed } from '../../src/ui/oncoming-traffic';

const games: SceneryGame[] = ['vluchten','route','speed','achtervolging','training','sprint8','ftp-test'];
const has=(game:SceneryGame,id:string)=>sceneryOptions(game).some(([v])=>v===id);

function fakeCanvas() {
  const draws: {src:string;args:number[]}[]=[];
  const g={save(){},restore(){},beginPath(){},rect(){},clip(){},fillRect(){},fillStyle:'',
    drawImage(im:{src:string},...args:number[]){draws.push({src:im.src,args});}} as unknown as CanvasRenderingContext2D;
  return {g,draws};
}
function fakeImages() {
  vi.stubGlobal('Image',class {src='';complete=true;naturalWidth=1600;naturalHeight=533;});
}
afterEach(()=>vi.unstubAllGlobals());

describe('Rotterdam and De Kuip environment contracts',()=>{
  it('uses the same availability as Alkmaar and AZ Stadion, and adds a static training location',()=>{
    expect(validScenery('rotterdam')).toBe('rotterdam');
    expect(validScenery('de-kuip')).toBe('de-kuip');
    for(const game of games){
      expect(has(game,'rotterdam')).toBe(has(game,'alkmaar'));
      expect(has(game,'de-kuip')).toBe(has(game,'az-stadion'));
    }
    expect(trainingLocations.some(([id])=>id==='de-kuip')).toBe(true);
    expect(roadTrafficAllowed('rotterdam')).toBe(true);
    expect(roadTrafficAllowed('de-kuip')).toBe(roadTrafficAllowed('az-stadion'));
  });
  it('moves the road opposite the rider and anchors the city crowd above the road',()=>{
    fakeImages();
    const render=(game:SceneryGame,d:number,crowd:boolean)=>{
      const {g,draws}=fakeCanvas();
      expect(drawRotterdam(g,1620,990,558,828,sceneryTravelOffset(game,d),crowd)).toBe(true);
      return draws;
    };
    const left=render('sprint8',80,true),right=render('route',80,false);
    const leftRoad=left.filter(x=>x.src.endsWith('rotterdam-road.webp'));
    const rightRoad=right.filter(x=>x.src.endsWith('rotterdam-road.webp'));
    // Left-facing rider sees the next tile 80 px to the right of origin;
    // right-facing rider sees its previous tile offset -80 px.
    expect(leftRoad.some(x=>Math.abs(x.args[0]!-80)<.01)).toBe(true);
    expect(rightRoad.some(x=>Math.abs(x.args[0]!+80)<.01)).toBe(true);
    const crowd=left.filter(x=>x.src.includes('feyenoord-crowd'));
    expect(crowd.length).toBeGreaterThan(0);
    expect(crowd.every(x=>Math.abs(x.args[1]!+x.args[3]!-558*.98)<.01)).toBe(true);
    expect(right.some(x=>x.src.includes('feyenoord-crowd'))).toBe(false);
  });
  it('uses the supplied stadium and draws Feyenoord supporters only on request',()=>{
    fakeImages();
    const quiet=fakeCanvas(),sprint=fakeCanvas();
    expect(drawDeKuip(quiet.g,1620,990,558,828,0,false)).toBe(true);
    expect(drawDeKuip(sprint.g,1620,990,558,828,-80,true)).toBe(true);
    expect(quiet.draws.some(x=>x.src.endsWith('de-kuip-road.webp'))).toBe(true);
    expect(quiet.draws.some(x=>x.src.includes('feyenoord-crowd'))).toBe(false);
    const crowd=sprint.draws.filter(x=>x.src.includes('feyenoord-crowd'));
    expect(crowd.length).toBeGreaterThan(0);
    expect(crowd.every(x=>Math.abs(x.args[5]!+x.args[7]!-(558+270*.28))<.01)).toBe(true);
  });
});
