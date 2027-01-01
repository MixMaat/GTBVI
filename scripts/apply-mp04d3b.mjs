// Guarded, local-only integration. Do not replace whole files from cached public views.
import { readFileSync, writeFileSync, renameSync, unlinkSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const tag = 'MP-04d3b';
const normalize = s => s.replace(/\r\n/g, '\n');
const count = (s, part) => s.split(part).length - 1;
function need(s, parts, file) {
  for (const p of parts) if (!s.includes(p)) throw Error(`${file}: voorwaarde ontbreekt: ${p.slice(0,120)}`);
}
const markerImport = "import { SprintRoadMarkers } from './sprint-road-markers'; // MP-04d3b";
const soloBlock = `    // start- en finishlijn (geblokte band)
    const finish = (x: number) => {
      const cw = 16 * s, rows = 6, rh = th / rows;
      for (let j = 0; j < rows; j++) for (let i = 0; i < 2; i++) { g.fillStyle = (i + j) % 2 ? '#fff' : '#000'; g.fillRect(x + (i * cw) / 2, ty + j * rh, cw / 2, rh); }
      g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 1; g.strokeRect(x, ty, cw, th);
    };
    const lijn = (rest: number) => finish(sprintLijnX(sprintVoorwielX(sx, s), rest) - 8*s);
    if (fase === 'prep' && f('_prepExact') <= 5) lijn(f('_prepExact'));
    if (fase === 'sprint' && f('_sprintT') < 1) lijn(-f('_sprintT'));
    if (fase === 'sprint' && f('_sprintT') >= 25) lijn(30-f('_sprintT'));
    if ((fase === 'rest' || fase === 'cool') && f('_pt') < 1) lijn(-f('_pt'));`;
const multiBlock = `      const front=640-150*(379/384-.5);
      const within=(elapsed-150)%120;
      let rest: number | undefined;
      if(phase.label==='Voorbereiden' && phase.remaining<=5) rest=phase.remaining;
      else if(sprint && within<1) rest=-within;
      else if(sprint && within>=25) rest=30-within;
      else if(elapsed>=180 && within>=30 && within<31) rest=30-within;
      if(rest!==undefined){const x=front-(front+40)*rest/5-8;for(let j=0;j<6;j++)for(let i=0;i<2;i++){g.fillStyle=(i+j)%2?'#fff':'#000';g.fillRect(x+i*8,ty+j*th/6,8,th/6);}}`;
const oldSelect = `    const entry = this.latest.get(rpc.id);
    if (!entry || entry.sample.at <= rpc.at) return rpc;
    const serverAge = serverNow - entry.sample.at;
    const localAge = localNow - entry.receivedAt;
    if (serverAge < -PRESENTATION_FUTURE_TOLERANCE_MS || serverAge >= PRESENTATION_MAX_AGE_MS ||
        localAge < 0 || localAge >= PRESENTATION_MAX_AGE_MS) return rpc;
    return entry.sample;`;
const oldError = `    if (!response.ok) { const detail = await response.json().catch(() => null) as { message?: string } | null; throw Error(\`Wedstrijdverbinding (\${response.status}): \${detail?.message ?? "Onbekende fout"}\`); }`;
const edits = {
  'src/ui/sprint8-view.ts': [
    ["import { drawScenery } from './scenery';", `import { drawScenery } from './scenery';\n${markerImport}`],
    ['  let laatsteVelden: Map<string, unknown> = new Map();', '  let laatsteVelden: Map<string, unknown> = new Map();\n  const roadMarkers = new SprintRoadMarkers();'],
    ["    if (!drawScenery(g,w,h,ty,ty+th,sceneryTravelOffset('sprint8',D),true,sceneryPreference('sprint8'))) {", "    const environment = sceneryPreference('sprint8');\n    const visualTravel = roadMarkers.advance(f('_el'), D, f('_el'), sprintVoorwielX(w / 2, s), 16*s);\n    if (!drawScenery(g,w,h,ty,ty+th,sceneryTravelOffset('sprint8',visualTravel),true,environment)) {"],
    ['(((i * sp + D) % total) + total) % total - sp', '(((i * sp + visualTravel) % total) + total) % total - sp'],
    ['((D % P) + P) % P', '((visualTravel % P) + P) % P'],
    [soloBlock, `    // Same visual scroll offset as the road. Timing remains model-owned.
    roadMarkers.draw(g, environment, w, ty, th, 16*s);`],
  ],
  'src/ui/multiplayer-sprint.ts': [
    ["import { drawScenery } from './scenery';", `import { drawScenery } from './scenery';\n${markerImport}\nimport { SprintRpcPacer, SPRINT_RPC_NORMAL_MS } from '../services/multiplayer/sprint-rpc-delay';`],
    ['  const results = new Map<number, ReturnType<typeof prijzen>>();', '  const results = new Map<number, ReturnType<typeof prijzen>>();\n  const roadMarkers = new SprintRoadMarkers();\n  const rpcPacer = new SprintRpcPacer();'],
    ["      const environment=sceneryPreference('sprint8');", "      const environment=sceneryPreference('sprint8');\n      const front=640-150*(379/384-.5);\n      const visualTravel=roadMarkers.advance(elapsed, offset, now/1000, front, 16);"],
    ["sceneryTravelOffset('sprint8',offset)", "sceneryTravelOffset('sprint8',visualTravel)"],
    [multiBlock, `      roadMarkers.draw(g, environment, w, ty, th, 16);`],
    ['    const current=sample();\n    try {', '    const current=sample();\n    const sentAt = performance.now();\n    let nextDelay = SPRINT_RPC_NORMAL_MS;\n    try {'],
    ['      syncedAt=reply.now; syncedLocal=performance.now(); players=reply.players; lastOk=performance.now();', '      syncedAt=reply.now; syncedLocal=performance.now(); players=reply.players; lastOk=performance.now();\n      const roundTripMs = syncedLocal - sentAt;'],
    ["      if(reply.now>=start+MATCH_SECONDS*1000){status.textContent='Training voltooid.';return;}", `      if(reply.now>=start+MATCH_SECONDS*1000){status.textContent='Training voltooid.';return;}
      // Do not slow down during a sprint, near a boundary, or while a payout
      // still needs official samples from either rider. No safety clock is reset.
      let resultsCurrent = true;
      for (let n=1;n<=8;n++) if (reply.now >= start+(180+(n-1)*120)*1000 && !results.has(n)) resultsCurrent = false;
      nextDelay = rpcPacer.next({ elapsedMs: reply.now-start, roundTripMs,
        ownAgeMs: own ? reply.now-own.at : Infinity,
        peerAgeMs: other ? reply.now-other.at : Infinity,
        localSamplePresent: current != null,
        realtimeFresh: telemetry?.hasFreshPeer(rival.id, reply.now, performance.now()) === true,
        resultsCurrent });`],
    ["    } catch(e){if(stopped)return;status.textContent=String(e);if(performance.now()-lastOk>30000){abort('Wedstrijdverbinding verloren: '+String(e));return;}}\n    timer=setTimeout(()=>void tick(),500);", "    } catch(e){rpcPacer.reset();if(stopped)return;status.textContent=String(e);if(performance.now()-lastOk>30000){abort('Wedstrijdverbinding verloren: '+String(e));return;}}\n    if (!stopped) timer=setTimeout(()=>void tick(),nextDelay);"],
  ],
  'src/services/multiplayer/presentation-telemetry.ts': [
    [oldSelect, `    const entry = this.freshEntry(rpc.id, serverNow, localNow);
    return entry && entry.sample.at > rpc.at ? entry.sample : rpc;`],
    ['  select(rpc: MatchPlayer | undefined, serverNow: number, localNow: number): MatchPlayer | MatchTelemetrySample | undefined {', `  // MP-04d3b: independent freshness for pacing (even when RPC is newer).
  // Does not acknowledge safety or replace the authoritative RPC sample.
  private freshEntry(id: string, serverNow: number, localNow: number): Entry | undefined {
    if (!this.peers.has(id) || !Number.isFinite(serverNow) || !Number.isFinite(localNow) || serverNow < this.start) return undefined;
    const entry = this.latest.get(id);
    if (!entry) return undefined;
    const serverAge = serverNow - entry.sample.at, localAge = localNow - entry.receivedAt;
    if (serverAge < -PRESENTATION_FUTURE_TOLERANCE_MS || serverAge >= PRESENTATION_MAX_AGE_MS ||
        localAge < 0 || localAge >= PRESENTATION_MAX_AGE_MS) return undefined;
    return entry;
  }

  hasFreshPeer(id: string, serverNow: number, localNow: number): boolean {
    return !!this.freshEntry(id, serverNow, localNow);
  }

  select(rpc: MatchPlayer | undefined, serverNow: number, localNow: number): MatchPlayer | MatchTelemetrySample | undefined {`],
  ],
  'src/services/multiplayer/online.ts': [
    [oldError, `    if (!response.ok) {
      const detail = await response.json().catch(() => null) as { message?: string; code?: string } | null;
      // MP-04d3b: diagnose a rejected Sprint RPC; never ignore/retry it.
      // Only allow known SQL messages and a safe SQLSTATE; no payload or IDs.
      if (telemetryDebugEnabled()) {
        const known = ['Wedstrijd niet actief', 'Geen deelnemer', 'Ongeldige aanvraag', 'Ongeldige meting', 'Meting buiten bereik'];
        const reason = typeof detail?.message === 'string' && known.includes(detail.message) ? detail.message : 'unclassified';
        const sqlstate = typeof detail?.code === 'string' && /^[A-Z0-9]{5}$/.test(detail.code) ? detail.code : 'unknown';
        console.info('[GTBVI MP-04d3b] Sprint RPC error', JSON.stringify({ status: response.status, sqlstate, reason }));
      }
      throw Error(\`Wedstrijdverbinding (\${response.status}): \${detail?.message ?? "Onbekende fout"}\`);
    }`],
  ],
};

// Export the integration plan for local fixture tests; no write on import.
export { edits };
export function applyEdits(root, check = false) {
  const read = file => normalize(readFileSync(resolve(root,file),'utf8'));
  if (JSON.parse(read('package.json')).version !== '2.0.1') throw Error('Onverwachte packageversie.');
  for (const file of ['src/ui/sprint8-view.ts','src/ui/multiplayer-sprint.ts']) {
    const s = read(file);
    need(s, ['// MP-04d2: Sprint 8 never creates or draws road traffic'], file);
    if (/\b(?:createOncomingTraffic|roadTrafficAllowed|traffic\s*\.)|oncoming-traffic|road-traffic/.test(s)) throw Error(`Onverwachte verkeerscode in ${file}`);
  }
  need(read('src/ui/multiplayer-sprint.ts'), ['telemetry?: PresentationTelemetry','telemetry?.select(b,','rivalInfo.dataset.source = displaySource',"sceneryTravelOffset('sprint8',", 'offset += roadDelta', 'ty=h*.43,th=h*.34'], 'multiplayer-sprint.ts');
  need(read('src/ui/sprint8-view.ts'), ["sceneryTravelOffset('sprint8',", "const D = f('_D'), sx = f('_sx')", 'const ty = h * 0.43, th = h * 0.34'], 'sprint8-view.ts');
  need(read('src/ui/lobby-screen.ts'), ['safety!.wrap(online.exchange','new PresentationTelemetry(','sample => telemetry.accept(sample, performance.now())'], 'lobby-screen.ts');
  need(read('src/services/multiplayer/online.ts'), ['// MP-04d3a: optional passive network probe','sprintNetwork.wrapFetch(identity.fetchRpc)', '() => MATCH_STATUS_POLL_MS'], 'online.ts');
  need(read('src/services/multiplayer/match-safety.ts'), ['MATCH_REPLY_LIMIT_MS = 3000','MATCH_PEER_LIMIT_MS = 5000','MATCH_CHECK_INTERVAL_MS = 100'], 'match-safety.ts');
  need(read('src/services/multiplayer/sprint-match.ts'), ['MATCH_SECONDS = 1170','(t-150)/120','within < 30'], 'sprint-match.ts');
  need(read('src/games/sprint8/model.ts'), ['sprint: 30, rest: 90, warm: 150, cool: 150','this.D += this.v * dt'], 'model.ts');
  need(read('src/games/sprint8/game.ts'), ["key: '_el', value: s ? s.el : 0", "key: '_D', value: s ? s.D : 0"], 'game.ts');
  need(read('supabase/gtb_sprint_match_v1.sql'), ['a := p_start+150000+(i-1)*120000; b := a+30000;', 'overlap_ms := greatest(0,least(n,b)-greatest(old.at_ms,n-2000,a));', 'n-old.at_ms >= 250'], 'gtb_sprint_match_v1.sql');
  need(read('docs/multiplayer/MP-04d-realtime-telemetry.sql'), ['NEW.at_ms / 1000 = OLD.at_ms / 1000'], 'MP-04d-realtime-telemetry.sql');
  // Verify the exact road geometry and scroll contract used by all 14 environments.
  need(read('src/ui/scenery-627.ts'), ["return game === 'sprint8' ? -distance : distance;",'wrapOffset(d*layer.speed,width)'], 'scenery-627.ts');
  const data = read('src/ui/scenery-627-data.ts');
  for (const env of ['ocean-drive','suburbia']) {
    if (!new RegExp(`"file":\\s*"${env}/${env}-road-loop\\.png",\\s*"speed":\\s*1,\\s*"y":\\s*558`).test(data)) throw Error(`Onverwachte weglaag: ${env}`);
  }
  need(read('src/ui/scenery.ts'), ['drawDeKuip(g,w,h,roadTop,roadBottom,offset,crowd)','drawRotterdam(g,w,h,roadTop,roadBottom,offset,crowd)','strip([5],roadBottom,roadBottom-roadTop,1)'], 'scenery.ts');
  need(read('src/ui/philips-stadion-scene.ts'), ['const crowdBottom=top+(bottom-top)*.28;',"strip(['field'],top,bottom-top,1,fieldWidth);"], 'philips-stadion-scene.ts');
  need(read('src/ui/europe-scene.ts'), ["layer.role==='arena-floor')strip(fs,top,bottom-top,layer.speed,roadWidth)", 'feet=top+(bottom-top)*c.feetDepthFractionOfArenaFloor', 'strip([`${id}-road.webp`],top,bottom-top,1,roadWidth)'], 'europe-scene.ts');
  for (const [env, depth] of [['colosseum',.28],['roubaix',0]]) {
    const l=JSON.parse(read(`src/assets/scenery/${env}-layout.json`));
    if (l.optionalCrowdLayer?.feetDepthFractionOfArenaFloor !== depth || l.layerOrder?.find(x=>x.role==='arena-floor')?.speed !== 1) throw Error(`Onverwachte arena-layout: ${env}`);
  }
  for (const env of ['alkmaar','holland','rotterdam']) need(read(`src/ui/${env}-scene.ts`), ['strip([road],top,bottom-top,1,roadWidth)'], `${env}-scene.ts`);
  need(read('src/ui/eindhoven-scene.ts'), ["strip(['road'],bottom,bottom-top,1)"], 'eindhoven-scene.ts');
  need(read('src/ui/sprint-road-markers.ts'), ['export class SprintRoadMarkers'], 'sprint-road-markers.ts');
  need(read('src/services/multiplayer/sprint-rpc-delay.ts'), ['export class SprintRpcPacer'], 'sprint-rpc-delay.ts');
  read('tests/multiplayer/mp04d3b.test.ts');

  const changes = [];
  const installed = [];
  for (const [file, plan] of Object.entries(edits)) {
    const path=resolve(root,file), original=readFileSync(path,'utf8');
    let next=normalize(original);
    const already = plan.every(([,after])=>count(next,after)===1);
    if (already) { installed.push(file); continue; }
    for (const [before,after] of plan) {
      if (count(next,before)!==1 || next.includes(after)) throw Error(`${file}: onverwacht of gedeeltelijk bronanker: ${before.slice(0,120)}`);
      next=next.replace(before,()=>after);
    }
    const tmp=`${path}.${tag}.tmp`, backup=`${path}.${tag}.bak`;
    if (existsSync(tmp)||existsSync(backup)) throw Error(`Oude tijdelijke bestanden: ${file}`);
    changes.push({ path, original, next:original.includes('\r\n')?next.replace(/\n/g,'\r\n'):next, tmp, backup });
  }
  if (installed.length && changes.length) throw Error('Gedeeltelijk geinstalleerde MP-04d3b. Herstel eerst alle vier bronbestanden.');
  if (check || !changes.length) return changes.length;
  const created=[]; const committed=[];
  try {
    for (const c of changes) {
      if (readFileSync(c.path,'utf8')!==c.original) throw Error(`Tussentijds gewijzigd: ${c.path}`);
      writeFileSync(c.tmp,c.next,{flag:'wx',encoding:'utf8'});created.push(c.tmp);
      writeFileSync(c.backup,c.original,{flag:'wx',encoding:'utf8'});created.push(c.backup);
    }
    for (const c of changes) if(readFileSync(c.path,'utf8')!==c.original) throw Error(`Tussentijds gewijzigd: ${c.path}`);
    for (const c of changes) { renameSync(c.tmp,c.path);committed.push(c); }
  } catch (error) {
    for (const c of committed.reverse()) {
      try { renameSync(c.backup,c.path); } catch { console.error(`Herstel handmatig uit ${c.backup}`); created.splice(created.indexOf(c.backup),1); }
    }
    for (const p of created) if(existsSync(p)) try { unlinkSync(p); } catch { /* preserve */ }
    throw error;
  }
  for (const c of changes) try { unlinkSync(c.backup); } catch { console.warn(`Verwijder zelf backup: ${c.backup}`); }
  return changes.length;
}
if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try { const check=process.argv.includes('--check');const n=applyEdits(process.cwd(),check);console.log(`${tag}: ${n} bestaande bestanden ${check?'gereed (niets geschreven)':'gewijzigd'}.`); }
  catch (error) { console.error(String(error)); process.exitCode=1; }
}
