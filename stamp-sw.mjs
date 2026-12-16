// Na de build: zet een unieke cache-versie in dist/sw.js, zodat een nieuwe build oude caches vervangt.
import { readFileSync, writeFileSync } from 'node:fs';
const path = new URL('../dist/sw.js', import.meta.url);
const stamp = Date.now().toString(36);
writeFileSync(path, readFileSync(path, 'utf8').replace('__BUILD__', stamp));
console.log('sw.js versie:', stamp);
