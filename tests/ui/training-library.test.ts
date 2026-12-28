import { afterEach, describe, expect, it, vi } from 'vitest';
import { Router } from '../../src/core/router';
import { trainingCreator } from '../../src/ui/training-creator';
import { trainingSummary, trainingCatalog } from '../../src/services/training/catalog';
import type { Training } from '../../src/services/training/model';
const key='gtb-training-library-v1';
const inbox='gtb-studio-inbox-v1:training:new';
const erg:Training={name:'Interval',segments:[{mode:'erg',seconds:1200,target:60},{mode:'erg',seconds:600,target:120}]};
const sim:Training={name:'Heuvel',segments:[{mode:'sim',seconds:900,target:5}]};
const mix:Training={name:'Combi',segments:[...erg.segments,...sim.segments]};
const entries=[{id:'a',training:erg},{id:'b',training:sim},{id:'c',training:mix}];
let router:Router|undefined;
afterEach(async()=>{if(router)await router.setRoot({id:'empty',mount:()=>document.createElement('div')},undefined);router=undefined;localStorage.removeItem(key);localStorage.removeItem(inbox);localStorage.removeItem('gtb-training-location-v1');document.body.replaceChildren();});
describe('Trainingsbibliotheek 6A',()=>{
 it('classificeert uitsluitend pure ERG en gebruikt duurgewogen gemiddelde',()=>{
  expect(trainingSummary(erg)).toMatchObject({seconds:1800,mode:'erg',average:80,intensity:'medium'});
  expect(trainingSummary(sim)).toMatchObject({mode:'sim',average:null,intensity:'unknown'});
  expect(trainingSummary(mix)).toMatchObject({mode:'mixed',intensity:'unknown'});
  const f={query:'',mode:'all',duration:'all',intensity:'all',sort:'intensity',direction:'desc'};
  expect(trainingCatalog(entries,f)[0]?.id).toBe('a');
  expect(trainingCatalog(entries,{...f,query:'interval',duration:'medium'}).map(e=>e.id)).toEqual(['a']);
 });
 it('toont rival eerst, filtert, start vanuit detail en ververst na Studio-opslag',async()=>{
  localStorage.setItem(key,JSON.stringify(entries));const host=document.createElement('div');document.body.append(host);router=new Router(host);
  await router.setRoot({id:'home',mount:()=>document.createElement('div')},undefined);const start=vi.fn();router.push(trainingCreator(router,start),undefined);
  const page=host.querySelector('.training-editor')!;expect(page.querySelector('button')?.textContent).toContain('TRAIN WITH THE RIVALS');expect(page.textContent).not.toContain('Opslaan');
  expect(page.querySelectorAll('.training-card')).toHaveLength(3);
  const mode=page.querySelector<HTMLSelectElement>('[aria-label="Trainingsvorm"]')!;mode.value='erg';mode.dispatchEvent(new Event('change'));expect(page.querySelectorAll('.training-card')).toHaveLength(1);
  page.querySelector<HTMLButtonElement>('.training-card')!.click();expect(router.currentId).toBe('training:a');
  const detail=host.querySelector('.training-detail')!;expect(detail.querySelectorAll('.gtb-environment-tile')).toHaveLength(4);
  [...detail.querySelectorAll('button')].find(b=>b.textContent==='START TRAINING')!.click();expect(start).toHaveBeenCalledWith(erg);
  await router.pop();localStorage.setItem(inbox,JSON.stringify({...erg,name:'Studio nieuw'}));window.dispatchEvent(new Event('focus'));
  expect(page.querySelectorAll('.training-card')).toHaveLength(2);expect(localStorage.getItem(inbox)).toBeNull();
  expect(page.textContent).toContain('GTBVI STUDIO');
 });
});
