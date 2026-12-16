// Controle van de build-uitvoer vóór publicatie. Faalt bij elke afwijking (exit code 1).
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const DIST = new URL('../dist/', import.meta.url).pathname;
// Basispad: standaard /GTBVI/ (https://mixmaat.github.io/GTBVI/); overschrijfbaar met GTB_BASE
const BASE = process.env.GTB_BASE ?? '/GTBVI/';
const BASE_NAAM = BASE.replace(/^\/+|\/+$/g, '');
const fail = [];
const need = (cond, msg) => { if (!cond) fail.push(msg); };

need(existsSync(join(DIST, 'index.html')), 'dist/index.html ontbreekt');
need(existsSync(join(DIST, 'sw.js')), 'dist/sw.js ontbreekt');
need(existsSync(join(DIST, 'manifest.webmanifest')), 'dist/manifest.webmanifest ontbreekt');
need(existsSync(join(DIST, 'icon-192.png')) && existsSync(join(DIST, 'icon-512.png')), 'iconen ontbreken');
need(existsSync(join(DIST, '.nojekyll')), 'dist/.nojekyll ontbreekt (nodig voor GitHub Pages)');
need(existsSync(join(DIST, 'ftms-check.html')), 'hardware-testpagina ontbreekt');

const html = readFileSync(join(DIST, 'index.html'), 'utf8');
need(html.includes(`${BASE}assets/`), `index.html laadt assets niet onder ${BASE}`);
need(!new RegExp(`(src|href)="\\/(?!${BASE_NAAM}\\/)[^"]*"`).test(html), `index.html bevat een absoluut pad buiten ${BASE}`);

const sw = readFileSync(join(DIST, 'sw.js'), 'utf8');
need(!sw.includes('__BUILD__'), 'sw.js heeft nog geen cacheversie (stamp-sw niet gedraaid)');
need(!sw.includes('skipWaiting'), 'sw.js mag geen skipWaiting bevatten');

// Geen geheimen in de uitvoer
const secretRe = /service_role|sb_secret|SUPABASE_SERVICE_ROLE_KEY\s*[=:]|BEGIN (RSA |)PRIVATE KEY/i;
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
for (const f of walk(DIST)) {
  if (!/\.(js|html|json|webmanifest|css|map)$/.test(f)) continue;
  if (secretRe.test(readFileSync(f, 'utf8'))) fail.push(`mogelijk geheim in ${relative(DIST, f)}`);
}

if (fail.length) {
  console.error('VERIFY MISLUKT:\n - ' + fail.join('\n - '));
  process.exit(1);
}
console.log('verify-dist: alle controles geslaagd');
