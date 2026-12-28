import { afterEach, expect, it, vi } from 'vitest';
import { createApp, type App } from '../../src/app';
import { SimulatorAdapter } from '../../src/services/device/adapters/simulator';
import { ManualClock } from '../../src/core/clock';
import speed from '../../src/games/speed/game';
let app:App|undefined;
afterEach(()=>{app?.shutdown();app=undefined;document.body.replaceChildren();});
it('verbergt alleen de tijdritduur in Survival en herstelt deze bij Tijdrit',async()=>{
 const root=document.createElement('div');document.body.append(root);const clock=new ManualClock(0);const adapter=new SimulatorAdapter(()=>clock.now());await adapter.connect();app=createApp({root,games:[speed],adapter,clock,loopMs:null});await vi.waitFor(()=>expect(app?.router.currentId).toBe('home'));
 root.querySelector<HTMLButtonElement>('[data-game-id="speed"]')!.click();await vi.waitFor(()=>expect(app?.router.currentId).toBe('instellingen:speed'));
 const mode=root.querySelector<HTMLSelectElement>('select[aria-label="Spelmodus"]')!;const duration=root.querySelector<HTMLSelectElement>('select[aria-label="Tijdrit (minuten)"]')!;
 duration.value='10';duration.dispatchEvent(new Event('change'));mode.value='Survival';mode.dispatchEvent(new Event('change'));expect(duration.hidden).toBe(true);expect(duration.previousElementSibling?.hasAttribute('hidden')).toBe(true);
 mode.value='Tijdrit';mode.dispatchEvent(new Event('change'));expect(duration.hidden).toBe(false);expect(duration.value).toBe('10');
});
