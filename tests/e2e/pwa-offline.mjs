// Echte browsertest (Chromium via playwright-core): PWA, service worker, offline starten en een rit.
// Draaien: npm run build && node tests/e2e/pwa-offline.mjs   (vereist een Chromium; zie CHROME_PATH)
// Gebruikt de productiebuild onder /GTBVI/ via `vite preview`. Geen netwerk nodig na de eerste load.
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';
import { existsSync, mkdirSync } from 'node:fs';

const PORT = 4173;
const BASE = `http://localhost:${PORT}/GTBVI/`;
// Chrome/Chromium: stel CHROME_PATH in; zonder die variabele gebruikt Playwright de eigen browser
const CHROME = process.env.CHROME_PATH || undefined;
const SHOTS = new URL('../../e2e-screenshots/', import.meta.url).pathname;
mkdirSync(SHOTS, { recursive: true });

const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  (' + detail + ')' : ''}`); };

const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE)).ok) break; } catch { /* nog niet */ } await wait(200); }

const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'allow' });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

try {
  // 1. Laden onder /GTBVI/
  await page.goto(BASE, { waitUntil: 'networkidle' });
  check('app laadt onder /GTBVI/', (await page.title()) === 'Grand Theft Bike VI');
  check('startscherm toont Vluchten en verbergt Free Ride', (await page.locator('button', { hasText: 'VLUCHTEN' }).count()) === 1 && (await page.locator('button', { hasText: 'FREE RIDE' }).count()) === 0);
  check('manifest is gekoppeld met relatief pad', (await page.locator('link[rel="manifest"]').getAttribute('href')) === './manifest.webmanifest');

  // 2. Service worker: registreren en activeren
  const swReady = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    return reg.scope;
  });
  check('service worker actief met scope onder /GTBVI/', swReady.endsWith('/GTBVI/'), swReady);

  // Herladen zodat de pagina door de service worker wordt beheerd
  await page.reload({ waitUntil: 'networkidle' });
  const controlled = await page.evaluate(() => !!navigator.serviceWorker.controller);
  check('pagina wordt beheerd door de service worker na herladen', controlled);
  await page.screenshot({ path: `${SHOTS}/01-home.png` });

  // 3. Offline starten
  await context.setOffline(true);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await wait(500);
  const offlineHome = await page.locator('button', { hasText: 'VLUCHTEN' }).count();
  check('app start offline vanuit de cache', offlineHome === 1);

  // 4. Profiel aanmaken (offline, IndexedDB)
  await page.locator('button', { hasText: 'PROFIEL AANMAKEN' }).click();
  await page.locator('.profile-form input').nth(0).fill('Testrijder');
  await page.locator('.profile-form input').nth(1).fill('70');
  await page.locator('.profile-form input').nth(2).fill('220');
  await page.locator('button', { hasText: 'OPSLAAN' }).click();
  await wait(400);
  check('profiel aanmaken werkt offline', (await page.locator('.profile').textContent())?.includes('Testrijder') ?? false);

  // 5. Simulatorvermogen instellen en Vluchten offline starten
  await page.evaluate(() => {
    const r = document.querySelectorAll('.sim input[type=range]');
    (r[0]).value = '200'; (r[0]).dispatchEvent(new Event('input'));
    (r[1]).value = '90'; (r[1]).dispatchEvent(new Event('input'));
  });
  await page.locator('button', { hasText: 'VLUCHTEN' }).click();
  await page.locator('button', { hasText: 'ALLEEN SPELEN' }).click();
  await page.locator('button', { hasText: '▶ Start' }).click();
  await wait(3500);                                  // 3 s aftelling
  await wait(3000);
  const tiles = await page.locator('.hud .tile').count();
  check('Vluchten offline: HUD toont spelgegevens', tiles >= 7, `${tiles} tegels`);
  check('Vluchten: power-upknoppen zijn aanwezig', (await page.locator('.screen.game button', { hasText: 'WINDVOORDEEL' }).count()) === 1 && (await page.locator('.screen.game button', { hasText: 'ROOKBOM' }).count()) === 1);
  await page.screenshot({ path: `${SHOTS}/02-vluchten-offline.png` });
  check('Vluchten: geluidsknoppen aanwezig', (await page.locator('.screen.game .mute').count()) === 1 && (await page.locator('.screen.game .next').count()) === 1);

  // 6. Afbreken moet de trainer vrijgeven en terugkeer naar de app toelaten
  await page.locator('.screen.game button', { hasText: '✖ Afbreken' }).click();
  await page.locator('button', { hasText: 'JA, AFBREKEN' }).click();
  await wait(500);
  check('Vluchten kan veilig worden afgebroken', (await page.locator('.screen.home').count()) === 1);

  // 7. Herladen offline: profiel blijft behouden
  await page.reload({ waitUntil: 'domcontentloaded' });
  await wait(400);
  check('profiel blijft na herladen (IndexedDB)', ((await page.locator('.profile').textContent()) ?? '').includes('Testrijder'));
} catch (e) {
  check('onverwachte fout tijdens de test', false, String(e).slice(0, 200));
} finally {
  await context.setOffline(false).catch(() => {});
  await browser.close();
  server.kill();
}

check('geen JavaScript-fouten in de console', errors.length === 0, errors.slice(0, 3).join(' | '));
const failed = results.filter((r) => !r.ok).length;
console.log(`\nE2E: ${results.length - failed} geslaagd, ${failed} mislukt, van ${results.length}`);
process.exit(failed ? 1 : 0);
