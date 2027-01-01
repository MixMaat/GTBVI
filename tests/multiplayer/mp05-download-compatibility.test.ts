import { describe, it } from 'vitest';
import assert from 'node:assert/strict';
import type { DownloadFile, DownloadManifest, DownloadModule } from '../../src/services/downloads/manager';
import { assertRelease, checkedManifest, matchFiles, missingMatchFiles, peerIds, preparedFor, validBuild } from '../../src/services/multiplayer/match-downloads';
const base = new URL('https://example.test/GTBVI/');
const build = 'a'.repeat(32), next = 'b'.repeat(32);
const file = (path: string): DownloadFile => ({path, url:path.split('/').map(encodeURIComponent).join('/'), bytes:100, sha256:'c'.repeat(64)});
const mod = (id: string, names: string[], dependencies: string[] = ['core']): DownloadModule => ({id, name:id, description:'', version:'v', required:id==='core', recommended:false, dependencies, bytes:names.length*100, files:names.map(file), localPaths:[]});
const rider = 'assets/cyclist-az-female-pedals-Abcd1234.webp', maya = 'assets/cyclist-maya-pedals-Abcd1234.webp', player = 'assets/cyclist-player-pedals-Abcd1234.webp';
const entry = new URL('assets/main-Abcd1234.js',base).href;
const envs = ['vice-city','ocean-drive','suburbia','eindhoven','philips-stadion','holland','alkmaar','az-stadion','italy','france','colosseum','roubaix','rotterdam','de-kuip'];
const paths = (id: string) => [`assets/${id}-road-Abcd1234.webp`];
const crowds = (stem:string) => [1,2,3].map(n=>`assets/${stem}-0${n}-Abcd1234.webp`);
function manifest(): DownloadManifest {
  const shared: Record<string,string[]> = {eindhoven:['assets/eindhoven-sky-Abcd1234.webp',...crowds('eindhoven-psv-crowd')], alkmaar:crowds('alkmaar-az-crowd'), rotterdam:crowds('rotterdam-feyenoord-crowd'), italy:crowds('italy-roman-crowd'), france:crowds('france-cycling-crowd')};
  return {schema:1, appVersion:'2.0.1', build, modules:[
    mod('core',['index.html','assets/main-Abcd1234.js'],[]),mod('scenery',['scenery-627/shared/shared-road-markings-loop.webp']),
    mod('sprites',[rider,maya,player,'assets/civilian-taxi-body-Abcd1234.webp','assets/cyclist-police-pedals-Abcd1234.webp','assets/powerup-smoke-Abcd1234.webp']),
    mod('vault',['assets/vault/vault-frame.webp','assets/vault/door-frames/vault-door-00.webp'],['core','sprites']),
    mod('effects',['assets/audio/sprint-start-Abcd1234.mp3']),mod('radio:mixmaat.mp3',['radio/mixmaat.mp3']),
    ...envs.map(id=>mod('environment:'+id,[...paths(id),...(shared[id]??[])],['core','scenery','sprites',...(id==='de-kuip'?['environment:rotterdam']:[])]))
  ]};
}
const select = (m: DownloadManifest, environment:string) => matchFiles(m,base,{game:'sprint8',environment,riderUrls:[new URL(rider,base).href,new URL(maya,base).href]}).map(f=>f.path);
const stamp = {code:'ABC123',build,peers:['a','b']};
const room = {code:'ABC123',players:[{id:'b',clientBuild:build},{id:'a',clientBuild:build}]};
describe('MP-05 match readiness and build compatibility',()=>{
  it('accepts a current controller and actual loaded entry',()=>{const m=checkedManifest(manifest());assert.doesNotThrow(()=>assertRelease(m,m,base,entry));});
  it('rejects a stale build even when the displayed app version is identical',()=>{const m=manifest();assert.throws(()=>assertRelease(m,{...m,build:next},base,entry),/andere GTBVI-build/);});
  it('rejects a script from another release and malformed build ids',()=>{const m=manifest();assert.throws(()=>assertRelease(m,m,base,new URL('assets/main-old.js',base).href),/andere GTBVI-build/);assert.equal(validBuild('2.0.1'),false);assert.throws(()=>checkedManifest({...m,build:'bad'}));});
  it('rejects manifest paths that escape the existing worker scope or duplicate paths',()=>{const m=manifest();m.modules[0]!.files.push(file('../outside.js'));assert.throws(()=>checkedManifest(m));const n=manifest();n.modules[0]!.files.push(file(rider));assert.throws(()=>checkedManifest(n));});
  it('selects all fourteen current Sprint 8 environments without radio or other riders',()=>{for(const environment of envs){const selected=select(manifest(),environment);assert.ok(selected.includes(paths(environment)[0]!));assert.ok(selected.includes(rider)&&selected.includes(maya));assert.ok(!selected.includes(player));assert.ok(!selected.includes('radio/mixmaat.mp3'));assert.ok(selected.includes('assets/audio/sprint-start-Abcd1234.mp3'));assert.ok(!selected.some(p=>p.includes('civilian-')));}});
  it('loads AZ crowds from Alkmaar without requiring the Alkmaar background',()=>{const selected=select(manifest(),'az-stadion');assert.ok(crowds('alkmaar-az-crowd').every(p=>selected.includes(p)));assert.ok(!selected.includes(paths('alkmaar')[0]!));});
  it('loads all other arena cross-assets without requiring full city/route modules',()=>{for(const [arena,city,crowd] of [['philips-stadion','eindhoven','eindhoven-psv-crowd'],['de-kuip','rotterdam','rotterdam-feyenoord-crowd'],['colosseum','italy','italy-roman-crowd'],['roubaix','france','france-cycling-crowd']] as const){const s=select(manifest(),arena);assert.ok(crowds(crowd).every(p=>s.includes(p)));assert.ok(!s.includes(paths(city)[0]!));if(arena==='philips-stadion')assert.ok(s.includes('assets/eindhoven-sky-Abcd1234.webp'));}});
  it('fails closed when a needed arena file or selected cyclist is absent',()=>{const m=manifest();m.modules.find(x=>x.id==='environment:alkmaar')!.files=[];assert.throws(()=>select(m,'az-stadion'),/stadionbestand/);const n=manifest();n.modules.find(x=>x.id==='sprites')!.files=[];assert.throws(()=>select(n,'vice-city'),/fietser/);});
  it('keeps vault co-op and versus separate from road environments',()=>{for(const game of ['vault-coop','vault-versus'] as const){const s=matchFiles(manifest(),base,{game,riderUrls:[new URL(rider,base).href]}).map(f=>f.path);assert.ok(s.includes('assets/vault/vault-frame.webp'));assert.ok(s.includes(rider));assert.ok(!s.some(p=>p.endsWith('-road-Abcd1234.webp')||p===maya));}});
  it('includes required chase objects but not unrelated selected riders',()=>{const s=matchFiles(manifest(),base,{game:'vluchten',environment:'vice-city',riderUrls:[new URL(rider,base).href]}).map(f=>f.path);assert.ok(s.some(p=>p.includes('civilian-'))&&s.some(p=>p.includes('cyclist-police'))&&s.some(p=>p.includes('powerup-')));assert.ok(!s.includes(maya));});
  it('checks individual cached paths even when an optional module is not fully installed',()=>{const m=manifest(), needed=matchFiles(m,base,{game:'sprint8',environment:'az-stadion',riderUrls:[new URL(rider,base).href]});for(const mod of m.modules)mod.localPaths=mod.files.filter(f=>f.path!==rider).map(f=>f.path);assert.deepEqual(missingMatchFiles(m,needed).map(f=>f.path),[rider]);m.modules.find(x=>x.id==='sprites')!.localPaths!.push(rider);assert.deepEqual(missingMatchFiles(m,needed),[]);});
  it('requires the local ready stamp and equal server build ids for every participant',()=>{assert.equal(preparedFor(undefined,room),false);assert.equal(preparedFor(stamp,room),true);assert.equal(preparedFor(stamp,{...room,players:[{id:'a',clientBuild:build},{id:'b',clientBuild:next}]}),false);assert.equal(preparedFor(stamp,{...room,players:[{id:'a',clientBuild:build},{id:'b'}]}),false);});
  it('rejects stale room or changed participants and supports arbitrary peer ordering',()=>{assert.deepEqual(peerIds([{id:'b'},{id:'a'}]),['a','b']);assert.equal(preparedFor(stamp,{...room,code:'DEF456'}),false);assert.equal(preparedFor(stamp,{...room,players:[{id:'a',clientBuild:build},{id:'c',clientBuild:build}]}),false);});
});
