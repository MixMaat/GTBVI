// One worker, one active release. The build inserts its own immutable file inventory.
// A newly installed worker waits for all clients of the previous worker to close.
const BUILD = '__BUILD__';
const MANIFEST = __DOWNLOAD_MANIFEST__;
const SCOPE = self.registration.scope;
const PREFIX = `gtbvi-download-v1:${new URL(SCOPE).pathname}:`;
const CACHE_VERSION = PREFIX + BUILD;
const META = new URL('__gtbvi_internal_manifest__', SCOPE).href;
const ROOT = new URL('./index.html', SCOPE).href;
const FILES = new Map(MANIFEST.modules.flatMap(m => m.files.map(f => [new URL(f.url, SCOPE).href, f])));
const MODULES = new Map(MANIFEST.modules.map(m => [m.id, m]));
const pending = new Map();

function urlOf(file) { return new URL(file.url, SCOPE).href; }
async function valid(response, file, onBytes) {
  if (!response || response.status !== 200 || response.type === 'opaque' || response.headers.has('content-range')) return false;
  let data;
  if (onBytes && response.body) {
    const reader = response.clone().body.getReader();
    const chunks = []; let size = 0, last = 0;
    try {
      for (;;) {
        const {done,value} = await reader.read(); if (done) break;
        size += value.byteLength;
        if (size > file.bytes) { void reader.cancel().catch(()=>{}); return false; }
        chunks.push(value);
        if (size-last >= 262144) { last=size; onBytes(size); }
      }
    } finally { reader.releaseLock(); }
    if (size !== file.bytes) return false;
    const bytes = new Uint8Array(size); let offset=0;
    for (const chunk of chunks) { bytes.set(chunk,offset); offset+=chunk.byteLength; }
    data=bytes;
  } else data=await response.clone().arrayBuffer();
  if (data.byteLength !== file.bytes) return false;
  const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', data))].map(x => x.toString(16).padStart(2, '0')).join('');
  return hash === file.sha256;
}
async function previousCaches() {
  const result = [];
  for (const key of await caches.keys()) {
    if (key === CACHE_VERSION || (!key.startsWith(PREFIX) && !key.startsWith('gtb-v2-'))) continue;
    const cache = await caches.open(key);
    if (key.startsWith('gtb-v2-')) {
      const requests=await cache.keys();
      if(requests.length && requests.every(r=>r.url.startsWith(SCOPE)) && requests.some(r=>r.url===ROOT || r.url===SCOPE)) result.push({cache,files:null});
      continue;
    }
    try {
      const metadata = await cache.match(META);
      if (!metadata) continue;
      const manifest = await metadata.json();
      result.push({ cache, files: new Map(manifest.modules.flatMap(m => m.files.map(f => [f.path, f.sha256]))) });
    } catch { /* incomplete or obsolete cache */ }
  }
  return result;
}
async function reuse(cache, file, previous) {
  const url = urlOf(file);
  for (const old of previous) {
    if (old.files && old.files.get(file.path) !== file.sha256) continue;
    const candidate = await old.cache.match(url);
    if (!candidate || !(await valid(candidate, file))) continue;
    await cache.put(url, candidate.clone());
    return candidate;
  }
  return null;
}
async function fetchVerified(file,onBytes) {
  const url = urlOf(file);
  for (const mode of ['default', 'reload']) {
    const response = await fetch(url, { cache: mode, credentials: 'same-origin' });
    if (await valid(response, file,onBytes)) return response;
  }
  throw new Error(`Bestand ontbreekt of heeft een andere versie: ${file.path}`);
}
// Downloads are deduplicated. A caller requiring installation checks the cache
// again; an online image can still be displayed if storage is temporarily full.
async function obtain(file, mustStore = false, onBytes) {
  const url = urlOf(file);
  const cache = await caches.open(CACHE_VERSION);
  let response = await cache.match(url);
  if (!response) {
    if (!pending.has(url)) {
      const work = (async () => {
        const res = await fetchVerified(file,onBytes);
        try { await cache.put(url, res.clone()); } catch (e) { console.warn('[GTBVI] cacheopslag mislukt', e); }
        return res;
      })().finally(() => pending.delete(url));
      pending.set(url, work);
    }
    response = (await pending.get(url)).clone();
  }
  if (mustStore && !(await cache.match(url))) throw new Error(`Onvoldoende opslagruimte: ${file.path}`);
  return response;
}
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_VERSION);
    const previous = await previousCaches();
    for (const module of MANIFEST.modules.filter(m => m.required)) {
      for (const file of module.files) {
        const existing = await cache.match(urlOf(file));
        if (existing && await valid(existing, file)) continue;
        if (existing) await cache.delete(urlOf(file));
        if (await reuse(cache, file, previous)) continue;
        await obtain(file, true);
      }
    }
    // Preserve unchanged, already-local optional assets without network traffic.
    // Storage failure here must not prevent the core from being installed.
    for (const module of MANIFEST.modules.filter(m => !m.required)) {
      for (const file of module.files) {
        try { if (!(await cache.match(urlOf(file)))) await reuse(cache, file, previous); }
        catch { /* optional cache entries can be fetched again */ }
      }
    }
    // Mark this cache as a completed release only after its required files exist.
    await cache.put(META, new Response(JSON.stringify(MANIFEST), { headers: { 'Content-Type': 'application/json' } }));
  })());
});
self.addEventListener('activate', event => {
  // The standard worker lifecycle guarantees that the previous worker has no
  // controlled clients when this runs. Never force activation/reload mid-ride.
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(PREFIX) && key !== CACHE_VERSION) await caches.delete(key);
    }
    // Migrate only legacy caches provably belonging to this deployment. Never
    // touch legacy caches shared with another application on the origin.
    for (const key of await caches.keys()) {
      if (!key.startsWith('gtb-v2-')) continue;
      const old=await caches.open(key), requests=await old.keys();
      if (requests.length && requests.every(r=>r.url.startsWith(SCOPE)) && requests.some(r=>r.url===ROOT || r.url===SCOPE)) await caches.delete(key);
    }
  })());
});

// A full, verified cached audio response can satisfy HTML Audio byte ranges.
// Never put a network 206 response into the full-file cache.
async function rangeResponse(response, range) {
  if (!range) return response;
  const match = /^bytes=(\d*)-(\d*)$/i.exec(range.trim());
  if (!match) return response; // RFC permits ignoring unsupported/multiple ranges
  const blob = await response.blob();
  const size = blob.size;
  const unsatisfied = () => new Response(null, {status:416, headers:{'Content-Range':`bytes */${size}`, 'Accept-Ranges':'bytes'}});
  const [, first, last] = match;
  if ((!first && !last) || !size) return unsatisfied();
  const start = first ? Number(first) : Math.max(0, size - Number(last));
  const end = first && last ? Math.min(Number(last), size - 1) : size - 1;
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start >= size || end < start || (!first && Number(last) <= 0)) return unsatisfied();
  const headers = new Headers();
  headers.set('Content-Type', response.headers.get('Content-Type') || blob.type || 'application/octet-stream');
  headers.set('Content-Range', `bytes ${start}-${end}/${size}`);
  headers.set('Content-Length', String(end-start+1));
  headers.set('Accept-Ranges', 'bytes');
  return new Response(blob.slice(start,end+1), { status: 206, headers });
}
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || req.headers.has('authorization')) return;
  const u = new URL(req.url);
  if (u.origin !== self.location.origin || !u.href.startsWith(SCOPE)) return;
  let url = u.href;
  if (req.mode === 'navigate' && (u.pathname === new URL(SCOPE).pathname || u.pathname === new URL(ROOT).pathname)) url = ROOT;
  const file = FILES.get(url);
  if (!file) return; // manifest/version checks and unknown or dynamic URLs are network-only
  const range = req.headers.get('range');
  const isRadio = file.path.startsWith('radio/');
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_VERSION);
    const local = await cache.match(url);
    if (local) return rangeResponse(local, range);
    if (isRadio || range) return fetch(req); // uncached radio streams without full download
    return obtain(file);
  })().catch(() => Response.error()));
});

// Small, version-pinned worker API for the download UI. Every operation uses
// the controller's embedded manifest, never the latest network manifest.
function selectedModules(ids) {
  const result = new Map();
  function visit(id) {
    const module = MODULES.get(id);
    if (!module) throw new Error(`Onbekende downloadmodule: ${id}`);
    if (result.has(id)) return;
    result.set(id, module);
    module.dependencies.forEach(visit);
  }
  MANIFEST.modules.filter(m => m.required).forEach(m => visit(m.id));
  ids.forEach(visit);
  return [...result.values()];
}
async function status() {
  const cache = await caches.open(CACHE_VERSION);
  const modules = [];
  const keys = new Set((await cache.keys()).map(req => req.url));
  for (const module of MANIFEST.modules) {
    let localBytes = 0, localFiles = 0; const localPaths = [];
    for (const file of module.files) if (keys.has(urlOf(file))) { localBytes += file.bytes; localFiles++; localPaths.push(file.path); }
    modules.push({ ...module, localBytes, localFiles, localPaths, installed: localFiles === module.files.length });
  }
  const installed = new Map(modules.map(m=>[m.id,m.installed]));
  function ready(id, seen=new Set()) {
    if (seen.has(id)) return false;
    const mod=MODULES.get(id); if (!mod || !installed.get(id)) return false;
    const path=new Set(seen); path.add(id);
    return mod.dependencies.every(dep=>ready(dep,path));
  }
  for (const module of modules) module.installed=ready(module.id);
  return { ...MANIFEST, modules };
}
let downloadJob = null;
self.addEventListener('message', event => {
  const port = event.ports[0];
  if (!port || !event.data || !['GTBVI_STATUS','GTBVI_DOWNLOAD','GTBVI_REMOVE'].includes(event.data.type)) return;
  const reply = (type, payload) => { try { port.postMessage({type, ...payload}); } catch { /* client closed */ } };
  event.waitUntil((async () => {
    try {
      if (event.data.type === 'GTBVI_STATUS') { reply('status', {manifest: await status()}); return; }
      if (event.data.build !== BUILD) throw new Error('De actieve versie is gewijzigd. Open downloadbeheer opnieuw.');
      if (!Array.isArray(event.data.ids) || !event.data.ids.every(id => typeof id === 'string')) throw new Error('Ongeldige modulekeuze.');
      if (downloadJob) throw new Error('Er loopt al een download.');
      if (event.data.type === 'GTBVI_REMOVE') {
        const ids = new Set(event.data.ids);
        for (const id of ids) if (!MODULES.has(id) || MODULES.get(id).required) throw new Error('De basisapplicatie kan niet worden verwijderd.');
        const cache = await caches.open(CACHE_VERSION);
        for (const id of ids) for (const file of MODULES.get(id).files) await cache.delete(urlOf(file));
        reply('complete', {manifest: await status()}); return;
      }
      const job = (async () => {
        const modules = selectedModules(event.data.ids);
        const cache = await caches.open(CACHE_VERSION);
        const missing = [];
        const keys = new Set((await cache.keys()).map(req => req.url));
        for (const module of modules) for (const file of module.files) if (!keys.has(urlOf(file))) missing.push({module, file});
        const totalBytes = missing.reduce((n,x) => n + x.file.bytes, 0);
        let doneBytes = 0, doneFiles = 0;
        for (const {module, file} of missing) {
          reply('progress', {module: module.id, file: file.path, doneBytes, totalBytes, doneFiles, totalFiles:missing.length});
          await obtain(file, true, bytes=>reply('progress',{module:module.id,file:file.path,doneBytes:doneBytes+bytes,totalBytes,doneFiles,totalFiles:missing.length}));
          doneBytes += file.bytes; doneFiles++;
        }
        reply('complete', {manifest: await status(), doneBytes, totalBytes, doneFiles, totalFiles:missing.length});
      })();
      downloadJob = job;
      try { await job; } finally { downloadJob = null; }
    } catch (e) { reply('error', {message: e instanceof Error ? e.message : String(e)}); }
    finally { port.close(); }
  })());
});
