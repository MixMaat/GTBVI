import { describe, it, expect } from 'vitest';
import { Router } from '../../src/core/router';
import { rulesButton } from '../../src/ui/game-rules';
import { gameRules } from '../../src/ui/game-rules-data';
describe('Spelregels', () => {
  it('keert terug naar hetzelfde scherm met behoud van invoer', async () => {
    const host = document.createElement('div'); const router = new Router(host);
    const input = document.createElement('input'); input.value = 'gekozen';
    const page = document.createElement('section'); const button = rulesButton(router,'vault-power'); page.append(input,button);
    await router.setRoot({id:'start',mount:()=>page},undefined);
    button.click(); expect(router.currentId).toBe('spelregels:vault-power'); expect(page.hidden).toBe(true);
    expect(host.querySelector('.rules-copy')?.textContent).toBe(gameRules['vault-power']?.text);
    host.querySelector<HTMLButtonElement>('.game-rules-screen button')!.click(); await Promise.resolve();
    expect(router.currentId).toBe('start'); expect(page.hidden).toBe(false); expect(input.value).toBe('gekozen');
  });
  it('heeft teksten voor alle spelvarianten',()=>{
    for(const id of ['vluchten','vluchten-online','sprint8','sprint8-online','ftp-test','vault-power','vault-cadence','vault-combination','vault-coop','vault-versus','route','free-ride']) expect(gameRules[id]?.text.length).toBeGreaterThan(0);
  });
});
