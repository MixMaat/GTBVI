import {describe,it,expect} from 'vitest';
import {advanceChase,initialChase} from '../../src/services/multiplayer/chase';
import type {Room} from '../../src/services/multiplayer/lobby';
const room:Room={code:'ABCDEF',host:'a',startsAt:0,settings:{game:'vluchten',duration:5,simulator:true},players:[{id:'a',name:'A',ftp:200,ready:true,trainer:'simulator'},{id:'b',name:'B',ftp:300,ready:true,trainer:'simulator'}]};
const input=(power:number,at=38000)=>({power,cadence:90,at,activate:null,serial:0,stop:false});
describe('chase',()=>{it('equal relative power keeps gap',()=>expect(advanceChase(initialChase(),room,{a:input(200),b:input(300)},38000,1).gap).toBe(70));it('police closes gap',()=>expect(advanceChase(initialChase(),room,{a:input(200),b:input(330)},38000,1).gap).toBeCloseTo(69));it('warmup does not change gap',()=>expect(advanceChase(initialChase(),room,{a:input(0,10000),b:input(300,10000)},10000,1).gap).toBe(70));it('smoke slows police',()=>{const s=initialChase();s.boosts.a={charge:0,earned:0,until:5,effect:'smoke',serial:1,held:false};expect(advanceChase(s,{...room,settings:{...room.settings,arcade:true}},{a:input(200),b:input(300)},38000,1).gap).toBeCloseTo(71);});});

for (const [id, boost] of [['a','adrenaline'],['a','smoke'],['b','adrenaline'],['b','siren'],['b','roadblock']] as const) {
 it(`${id} ${boost} lasts five seconds`,()=>{
  const s=initialChase();
  s.boosts[id]={charge:0,earned:0,until:0,effect:null,serial:0,held:true};
  const players={a:input(200),b:input(300)};
  const next=advanceChase(s,{...room,settings:{...room.settings,arcade:true}},{...players,[id]:{...players[id],activate:boost,serial:1}},38000,1);
  expect(next.boosts[id]?.effect).toBe(boost);
  expect(next.boosts[id]?.until).toBe(6);
  const expired=advanceChase(next,{...room,settings:{...room.settings,arcade:true}},{a:input(200,43000),b:input(300,43000)},43000,1);
  expect(expired.gap).toBeCloseTo(next.gap);
 });
}
