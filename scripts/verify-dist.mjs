// Controle van de build-uitvoer vóór publicatie. Faalt bij elke afwijking (exit code 1).
import { fileURLToPath } from 'node:url';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const DIST = fileURLToPath(new URL('../dist/', import.meta.url));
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
need(BASE === '/' || !new RegExp(`(src|href)="\\/(?!${BASE_NAAM}\\/)[^"]*"`).test(html), `index.html bevat een absoluut pad buiten ${BASE}`);

// Controleer de daadwerkelijk door HTML geladen manifest-URL, niet alleen het bestaan van een kopie.
const pageUrl = new URL(BASE, 'https://example.invalid');
const manifestTag = html.match(/<link\b[^>]*\brel=["']manifest["'][^>]*>/i)?.[0];
const manifestHref = manifestTag?.match(/\bhref=["']([^"']+)["']/i)?.[1];
const manifestUrl = new URL('manifest.webmanifest', pageUrl);
need(!!manifestHref && new URL(manifestHref, pageUrl).href === manifestUrl.href,
  'index.html verwijst niet naar het manifest in de hoofdmap');
const manifest = JSON.parse(readFileSync(join(DIST, 'manifest.webmanifest'), 'utf8'));
for (const key of ['id', 'start_url', 'scope']) {
  need(typeof manifest[key] === 'string' && new URL(manifest[key], manifestUrl).href === pageUrl.href,
    `manifest ${key} verwijst niet naar de hoofdmap`);
}
for (const size of [192, 512]) {
  const icon = manifest.icons?.find(i => i.sizes === `${size}x${size}` && (!i.purpose || i.purpose.split(/\s+/).includes('any')));
  const expected = new URL(`icon-${size}.png`, pageUrl);
  need(!!icon && new URL(icon.src, manifestUrl).href === expected.href, `manifest icoon ${size} heeft een onjuist pad`);
  const png = readFileSync(join(DIST, `icon-${size}.png`));
  need(png.length >= 24 && png.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) &&
    png.readUInt32BE(16) === size && png.readUInt32BE(20) === size, `icoon ${size} is geen PNG met de juiste afmetingen`);
}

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
