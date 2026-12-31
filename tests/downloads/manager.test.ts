import { describe, expect, it } from 'vitest';
import { dependencyIds, presetIds, progressPercent, remainingBytes, starsFor, updateBytes, type DownloadManifest, type DownloadModule } from '../../src/services/downloads/manager';
const mod=(id:string,bytes:number,required=false,recommended=false,dependencies:string[]=[]):DownloadModule=>({id,name:id,description:id,bytes,required,recommended,dependencies,version:'v1',files:[{path:id,url:id,bytes,sha256:'same'}]});
const manifest:DownloadManifest={schema:1,appVersion:'2.0.1',build:'test',modules:[{...mod('core',100,true),installed:true,localBytes:100},mod('sprites',200,false,true,['core']),mod('environment:italy',300,false,false,['sprites']),mod('radio:x',1000,false,false,['core'])]};
describe('modulaire downloads',()=>{
  it('compact, standaard en compleet maken verschillende keuzes zonder radio in standaard',()=>{
    expect(presetIds(manifest,'compact')).toEqual(['core']);expect(presetIds(manifest,'standard')).toEqual(['core','sprites']);expect(presetIds(manifest,'complete')).toHaveLength(4);
  });
  it('eigen keuze telt afhankelijkheden maar niet de reeds lokale basis',()=>{
    expect([...dependencyIds(manifest,['environment:italy'])].sort()).toEqual(['core','environment:italy','sprites']);expect(remainingBytes(manifest,['environment:italy'])).toBe(500);
  });
  it('update telt alleen bestanden die niet met dezelfde hash lokaal aanwezig zijn',()=>{
    expect(updateBytes(manifest,mod('core',100,true))).toBe(0);expect(updateBytes(manifest,mod('sprites',200))).toBe(200);
  });
  it('zes sterren en 100% verschijnen pas na verificatie',()=>{
    const p={doneBytes:100,totalBytes:100,doneFiles:1,totalFiles:1};expect(progressPercent(p)).toBe(99);expect(starsFor(99)).toBe(5);expect(progressPercent(p,true)).toBe(100);expect(starsFor(100)).toBe(6);expect(starsFor(50)).toBe(3);
  });
});
