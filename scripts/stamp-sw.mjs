import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
const digest = value => createHash('sha256').update(value).digest('hex');
const slash = p => p.split(sep).join('/');
const envs = ['philips-stadion', 'az-stadion', 'ocean-drive', 'vice-city', 'colosseum', 'eindhoven', 'suburbia', 'alkmaar', 'holland', 'roubaix', 'italy', 'france', 'rotterdam', 'de-kuip'];
const labels = {'philips-stadion':'Philips Stadion','az-stadion':'AZ Stadion','ocean-drive':'Ocean Drive','vice-city':'Vice City','colosseum':'Colosseum','eindhoven':'Eindhoven','suburbia':'Suburbia','alkmaar':'Alkmaar','holland':'Holland','roubaix':'Wielerbaan Roubaix','italy':'Italië','france':'Frankrijk','rotterdam':'Rotterdam','de-kuip':'De Kuip'};
const radioLabels = {'sundisco.mp3':'SunDisco Radio','little-palm.mp3':'Little Palm Radio','mj-tribute.mp3':'MJ Tribute FM','mixmaat.mp3':'MixMaatFM','minister-of-funk.mp3':'Minister of Funk'};
const descriptions = {
 core: ['Basisapplicatie', 'Applicatiecode, stijlen, lettertypen en basisbestanden.'],
 sprites: ['Personages en voertuigen', 'Fietsers, animaties, voertuigen en spelobjecten.'],
 scenery: ['Overige omgevingen', 'Gedeelde en overige achtergrondbestanden.'],
 vault: ['Open de Kluis', 'Kluis, animaties en gedeelde trainerobjecten.'],
 training: ['Trainingsomgevingen', 'Achtergronden voor stationaire trainingen.'],
 effects: ['Geluidseffecten', 'Losse audio-effecten.'],
 media: ['Overige afbeeldingen en bestanden', 'Menu-afbeeldingen, illustraties en overige statische bestanden.'],
};
export function moduleFor(path) {
 const name = path.split('/').at(-1).toLowerCase();
 if (path.startsWith('radio/') && /\.(mp3|ogg|m4a|wav|aac|flac|opus)$/i.test(name)) return `radio:${path.slice(6)}`;
 if (path.startsWith('assets/vault/') || /^vault-/.test(name)) return 'vault';
 if (path.startsWith('assets/training/') || name.startsWith('training-')) return 'training';
 if (/^(?:cyclist-player|cyclist-opponent|police-car|title)(?:-[a-z0-9_-]{8})?\.(webp|jpg)$/.test(name)) return 'core';
 if (/^(index\.html|manifest\.webmanifest|icon-(192|512)\.png|assets\/audio\/busted\.mp3)$/.test(path) || /\.(js|mjs|css|woff2?|ttf|otf)$/i.test(path)) return 'core';
 if (/\.(mp3|ogg|m4a|wav|aac|flac|opus)$/i.test(name)) return 'effects';
 if (/^(cyclist-|civilian-|police-|powerup-|escape-shop-)/.test(name)) return 'sprites';
 const env = envs.find(e => name.startsWith(`${e}-`) || path.split('/').includes(e));
 if (env) return `environment:${env}`;
 if (path.startsWith('scenery-627/') || /^(skyline|sky-|road-|crowd-|sidewalk-|buildings-|palm|street)/.test(name)) return 'scenery';
 return 'media';
}
function walk(root, dir = root) {
 return readdirSync(dir, { withFileTypes: true }).sort((a,b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0).flatMap(entry => {
  const path = join(dir, entry.name);
  if (entry.isDirectory()) return walk(root, path);
  if (!entry.isFile()) return [];
  const rel = slash(relative(root, path));
  if (rel.split('/').some(part => part.startsWith('.')) || ['sw.js','download-manifest.json'].includes(rel) || /\.map$/i.test(rel)) return [];
  return [rel];
 });
}
export function buildManifest(root, appVersion, workerTemplate) {
 const filesByModule = new Map();
 for (const path of walk(root)) {
  const data = readFileSync(join(root, path));
  const id = moduleFor(path);
  const file = { path, url: path.split('/').map(encodeURIComponent).join('/'), bytes: data.length, sha256: digest(data) };
  if (!filesByModule.has(id)) filesByModule.set(id, []);
  filesByModule.get(id).push(file);
 }
 const modules = [...filesByModule].sort(([a],[b]) => a < b ? -1 : a > b ? 1 : 0).map(([id, files]) => {
  const [name, description] = descriptions[id] ?? (id.startsWith('radio:')
    ? [radioLabels[id.slice(6)] ?? id.slice(6).replace(/\.[^.]+$/, ''), 'Radiostation voor offline gebruik.']
    : [labels[id.slice(12)] ?? id.slice(12).replaceAll('-', ' '), 'Omgeving en bijbehorende bestanden.']);
  return { id, name, description, required: id === 'core', recommended: ['sprites','scenery','effects','environment:vice-city','media'].includes(id), dependencies: id === 'core' ? [] : ['core', ...(id.startsWith('environment:') && filesByModule.has('scenery') ? ['scenery'] : []), ...((id.startsWith('environment:') || id === 'training' || id === 'vault') && filesByModule.has('sprites') ? ['sprites'] : []), ...(id === 'training' && filesByModule.has('vault') ? ['vault'] : []), ...(id === 'environment:de-kuip' && filesByModule.has('environment:rotterdam') ? ['environment:rotterdam'] : [])], version: digest(JSON.stringify(files)), bytes: files.reduce((n,f) => n + f.bytes, 0), files };
 });
 const manifest = { schema: 1, appVersion, modules };
 return { ...manifest, build: digest(JSON.stringify(manifest) + workerTemplate).slice(0, 32) };
}
// Keep the large existing illustrated Playbook intact; link its new location page
// in the output before hashing so the cached HTML matches the manifest.
export function linkRotterdamPlaybook(root) {
 const index = join(root, 'playbook', 'index.html');
 if (!existsSync(index) || !existsSync(join(root, 'playbook', 'rotterdam.html'))) return;
 const html = readFileSync(index, 'utf8');
 if (html.includes('id="gtb-rotterdam-playbook-link"')) return;
 const link = '<a id="gtb-rotterdam-playbook-link" href="./rotterdam.html" style="position:fixed;bottom:12px;right:12px;z-index:1000;padding:10px 14px;border:1px solid #39e6f4;border-radius:8px;color:#39e6f4;background:#140a24;font:700 14px system-ui;text-decoration:none">Rotterdam &amp; De Kuip</a>';
 if (!/<\/body\s*>/i.test(html)) throw new Error('Playbook: afsluitende body ontbreekt.');
 writeFileSync(index, html.replace(/<\/body\s*>/i, end => link+end));
}
export function stamp(root, appVersion) {
 const sw = join(root, 'sw.js');
 const template = readFileSync(sw, 'utf8');
 if (!template.includes('__BUILD__') || !template.includes('__DOWNLOAD_MANIFEST__')) throw new Error('Onverwacht SW-template; voer eerst vite build uit.');
 linkRotterdamPlaybook(root);
 const manifest = buildManifest(root, appVersion, template);
 if (!manifest.modules.find(m => m.id === 'core')?.files.some(f => f.path === 'index.html')) throw new Error('Basisapplicatie ontbreekt.');
 writeFileSync(join(root, 'download-manifest.json'), JSON.stringify(manifest, null, 2));
 writeFileSync(sw, template.replace('__BUILD__', manifest.build).replace('__DOWNLOAD_MANIFEST__', () => JSON.stringify(manifest)));
 return manifest;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
 const root = fileURLToPath(new URL('../dist/', import.meta.url));
 const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
 const manifest = stamp(root, pkg.version);
 console.log(`sw.js versie: ${manifest.build}; ${manifest.modules.length} downloadmodules`);
 for (const m of manifest.modules) console.log(` ${m.id}: ${(m.bytes / 1024 / 1024).toFixed(2)} MiB (${m.files.length} bestanden)`);
}
