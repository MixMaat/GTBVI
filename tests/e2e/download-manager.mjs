// Real Chromium smoke test. Run after npm run build.
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';
import assert from 'node:assert/strict';
const base='http://localhost:4174/GTBVI/';
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--port','4174','--strictPort'],{stdio:'ignore'});
let browser;
try {
  let ready=false;for(let i=0;i<60;i++){try{ready=(await fetch(base)).ok;}catch{}if(ready)break;await wait(250);}assert.ok(ready,'preview did not start');
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,args:['--no-sandbox']});
  const context=await browser.newContext({serviceWorkers:'allow',viewport:{width:390,height:844}});
  const page=await context.newPage();
  await page.goto(base,{waitUntil:'domcontentloaded'});
  const no=page.getByRole('button',{name:'NEE, DOORGAAN',exact:true});
  await no.waitFor({timeout:15000}).catch(()=>{});
  if(await no.isVisible()){assert.equal(await page.locator('.modal[role=dialog]').count(),1);await no.click();}
  await page.getByText('DOWNLOADCENTRALE',{exact:true}).waitFor({timeout:120000});
  assert.equal(await page.locator('.modal[role=dialog]').count(),0,'fullscreen and configuration overlap');
  assert.ok((await page.locator('.gtbd-intro').textContent()).startsWith('🎙️ '),'briefing uses narrator emoji');
  const compact=page.getByRole('button',{name:'COMPACT',exact:true});
  const standard=page.getByRole('button',{name:'STANDAARD',exact:true});
  await standard.click();
  assert.equal(await standard.getAttribute('aria-pressed'),'true');
  await compact.click();
  assert.equal(await compact.getAttribute('aria-pressed'),'true');
  assert.equal(await standard.getAttribute('aria-pressed'),'false');
  const style=await compact.evaluate(b=>{const s=getComputedStyle(b);return {font:s.fontFamily,color:s.color,height:b.getBoundingClientRect().height};});
  assert.match(style.font,/Orbitron/i);assert.equal(style.color,'rgb(255, 224, 102)');assert.ok(style.height>=48);
  await page.getByRole('button',{name:'KEUZE BEVESTIGEN / DOWNLOADEN',exact:true}).click();
  await page.getByText('👮 CENTRALE: download voltooid. Je kunt verder fietsen.',{exact:true}).waitFor({timeout:120000});
  assert.equal(await page.locator('.gtbd-stars').textContent(),'★★★★★★');
  await page.locator('.gtbd-page').getByRole('button',{name:'TERUG',exact:true}).click();
  await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  const manifest=await page.evaluate(async()=>{const w=navigator.serviceWorker.controller;return await new Promise((resolve,reject)=>{const channel=new MessageChannel();channel.port1.onmessage=({data})=>{channel.port1.close();if(data.type==='status')resolve(data.manifest);else reject(new Error(data.message));};w.postMessage({type:'GTBVI_STATUS'},[channel.port2]);});});
  assert.ok(manifest.modules.filter(m=>m.required).every(m=>m.installed));assert.ok(manifest.modules.filter(m=>m.id.startsWith('radio:')).every(m=>!m.installed));
  await context.setOffline(true);await page.reload({waitUntil:'domcontentloaded'});await page.locator('[data-screen="home"]').waitFor();
  assert.equal(await page.locator('.gtbd-page:not([hidden])').count(),0,'configuration repeated');
  console.log('PASS: fullscreen sequencing, compact install, six stars, offline home, stored choice');
} finally {await browser?.close();server.kill();}
