// MP-04d2: guarded changes to the current MP-04d integration.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const solo = 'src/ui/sprint8-view.ts';
const multi = 'src/ui/multiplayer-sprint.ts';
const lobby = 'src/ui/lobby-screen.ts';
const helper = 'src/services/multiplayer/presentation-telemetry.ts';
const test = 'tests/multiplayer/mp04d2-presentation.test.ts';
const trafficImport = "import { createOncomingTraffic, roadTrafficAllowed } from './oncoming-traffic';";
const trafficInstance = 'const traffic = createOncomingTraffic();';
const soloDraw = "if (roadTrafficAllowed(sceneryPreference('sprint8'))) traffic.draw(g, w, ty, ty+th, true);";
const soloSync = "if (roadTrafficAllowed(sceneryPreference('sprint8'))) traffic.sync(Number(v.get('_el') ?? 0), Number(v.get('_D') ?? 0), canvas.width);";
const multiTraffic = "      if(roadTrafficAllowed(environment)) {\n        if(raw>=0 && phase.label!=='Afgelopen') traffic.advance(dt,roadDelta,w);\n        traffic.draw(g,w,ty,ty+th,true);\n      }\n";
const marker = '// MP-04d2: Sprint 8 never creates or draws road traffic';
const multiImport = "import type { PresentationTelemetry } from '../services/multiplayer/presentation-telemetry';";
const lobbyImport = "import { PresentationTelemetry } from '../services/multiplayer/presentation-telemetry';\nimport type { MatchTelemetrySample } from '../services/multiplayer/match-telemetry';";
const sourceAnchor = 'const a = players.find(p=>p.id===id), b = players.find(p=>p.id===rival.id), local = sample();';
const selectLine = "    const displayPeer = raw >= 0 && phase.label !== 'Afgelopen' ? telemetry?.select(b, syncedAt+now-syncedLocal, now) ?? b : b;";
const lobbyStart = 'const r=room; matchStop = mountProtected(r, (safety, confirm)=>mountMultiplayerSprint';
const lobbyStartNew = "const r=room; const telemetry = new PresentationTelemetry(r.startsAt!, id, r.players.map(p => p.id)); matchStop = mountProtected(r, (safety, confirm)=>mountMultiplayerSprint";
const lobbyEnd = 'riderId(o.rider), o.trainer), true);';
const lobbyEndNew = 'riderId(o.rider), o.trainer, telemetry), true, sample => telemetry.accept(sample, performance.now()));';
const watchOld = 'online.backend.watchMatch(r.code, r.startsAt!, listener, r.players.map(p => p.id))';
const watchNew = 'online.backend.watchMatch(r.code, r.startsAt!, listener, r.players.map(p => p.id), onTelemetry)';

function replaceOnce(source, before, after, name) {
  if (source.split(before).length !== 2) throw Error(`Bronanker niet uniek of ontbreekt: ${name}: ${before.slice(0,120)}`);
  return source.replace(before, () => after);
}
function removeLine(source, line, name) {
  const matches = source.split('\n').filter(s => s.trim() === line);
  if (matches.length !== 1) throw Error(`Regel niet uniek of ontbreekt: ${name}: ${line}`);
  return source.split('\n').filter(s => s.trim() !== line).join('\n');
}
function noTraffic(source, name) {
  if (/\b(?:createOncomingTraffic|roadTrafficAllowed|traffic\s*\.)|oncoming-traffic|road-traffic/.test(source)) {
    throw Error(`Onverwachte resterende verkeerscode: ${name}`);
  }
}
function editSolo(s) {
  s = replaceOnce(s, trafficImport, marker, solo);
  for (const line of [trafficInstance, soloDraw, soloSync]) s = removeLine(s, line, solo);
  noTraffic(s, solo);
  return s;
}
function editMulti(s) {
  s = replaceOnce(s, trafficImport, `${marker}\n${multiImport}`, multi);
  s = removeLine(s, trafficInstance, multi);
  s = replaceOnce(s, multiTraffic, '', multi);
  s = replaceOnce(s, 'trainer?: () => string): () => void {', 'trainer?: () => string, telemetry?: PresentationTelemetry): () => void {', multi);
  s = replaceOnce(s, sourceAnchor, `${sourceAnchor}\n${selectLine}`, multi);
  s = replaceOnce(s, '${b?.power ?? 0} W · ${b?.cadence ?? 0} rpm', '${displayPeer?.power ?? 0} W · ${displayPeer?.cadence ?? 0} rpm', multi);
  const infoLine = s.split('\n').filter(line => line.includes('rivalInfo.textContent =') && line.includes('displayPeer?.power'));
  if (infoLine.length !== 1) throw Error('Onverwachte rivalInfo-regel');
  s = replaceOnce(s, infoLine[0], `${infoLine[0]}\n    const displaySource = !displayPeer ? 'none' : displayPeer === b ? 'rpc' : 'realtime';\n    if (rivalInfo.dataset.source !== displaySource) rivalInfo.dataset.source = displaySource;`, multi);
  s = replaceOnce(s, 'rivalPhase=pedalFrame(rivalPhase,b?.cadence??0,dt)', 'rivalPhase=pedalFrame(rivalPhase,displayPeer?.cadence??0,dt)', multi);
  noTraffic(s, multi);
  return s;
}
function editLobby(s) {
  s = replaceOnce(s, "import { mountMultiplayerSprint } from './multiplayer-sprint';", `import { mountMultiplayerSprint } from './multiplayer-sprint';\n${lobbyImport}`, lobby);
  s = replaceOnce(s, 'allowCountdown = false) =>', 'allowCountdown = false, onTelemetry?: (sample: MatchTelemetrySample) => void) =>', lobby);
  s = replaceOnce(s, watchOld, watchNew, lobby);
  s = replaceOnce(s, lobbyStart, lobbyStartNew, lobby);
  s = replaceOnce(s, lobbyEnd, lobbyEndNew, lobby);
  return s;
}
function requireAll(source, required, file) {
  for (const anchor of required) if (!source.includes(anchor)) throw Error(`MP-04d-voorwaarde ontbreekt: ${file}: ${anchor}`);
}
function verifyUpdated(name, source) {
  if (name === solo) { requireAll(source, [marker], name); noTraffic(source, name); }
  if (name === multi) {
    noTraffic(source, name);
    requireAll(source, [marker, multiImport, 'telemetry?: PresentationTelemetry', selectLine,
      '${displayPeer?.power ?? 0} W · ${displayPeer?.cadence ?? 0} rpm',
      'rivalPhase=pedalFrame(rivalPhase,displayPeer?.cadence??0,dt)', 'rivalInfo.dataset.source = displaySource'], name);
  }
  if (name === lobby) requireAll(source, [lobbyImport, 'onTelemetry?: (sample: MatchTelemetrySample) => void', watchNew, lobbyStartNew, lobbyEndNew], name);
}
export function applyEdits(root, checkOnly = false) {
  const read = name => readFileSync(resolve(root,name),'utf8').replace(/\r\n/g,'\n');
  if (JSON.parse(read('package.json')).version !== '2.0.1') throw Error('Onverwachte GTBVI-versie.');
  requireAll(read('src/services/multiplayer/online.ts'), ['onTelemetry?: (sample: MatchTelemetrySample) => void', '...(onTelemetry ? { onTelemetry } : {})'], 'online.ts');
  requireAll(read('src/services/multiplayer/lobby-realtime.ts'), ['this.telemetryOrder?.accept(p.payload, uid)', 'this.o.onTelemetry?.(sample)'], 'lobby-realtime.ts');
  requireAll(read('src/ui/online-match-safety.ts'), ['o.watchStatus(status =>', 'offStatus = off'], 'online-match-safety.ts');
  requireAll(read('src/services/multiplayer/match-telemetry.ts'), ['export interface MatchTelemetrySample', 'export class MatchTelemetryOrder'], 'match-telemetry.ts');
  read(helper); read(test);
  const files = [[solo,editSolo],[multi,editMulti],[lobby,editLobby]].map(([name,edit]) => {
    const path = resolve(root,name), original = readFileSync(path,'utf8');
    const text = original.replace(/\r\n/g,'\n');
    const already = name === lobby ? text.includes(lobbyStartNew) : text.includes(marker);
    const updated = already ? text : edit(text);
    verifyUpdated(name, updated);
    return {path, original, already, updated: original.includes('\r\n') ? updated.replace(/\n/g,'\r\n') : updated};
  });
  if (files.some(f=>f.already) && !files.every(f=>f.already)) throw Error('Gedeeltelijke MP-04d2-integratie; niets aangepast.');
  const changes = files.filter(f=>f.original!==f.updated);
  for (const f of files) if (readFileSync(f.path,'utf8')!==f.original) throw Error(`Bron tussentijds gewijzigd: ${f.path}`);
  if (checkOnly) return changes.length;
  const written = [];
  try { for (const f of changes) { written.push(f); writeFileSync(f.path,f.updated,'utf8'); } }
  catch (error) { for (const f of written) writeFileSync(f.path,f.original,'utf8'); throw error; }
  return changes.length;
}
if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try {
    const check = process.argv.includes('--check');
    const count = applyEdits(process.cwd(),check);
    console.log(`MP-04d2: ${count} bestaande bestanden ${check?'gereed voor wijziging (niets geschreven)':'gewijzigd'}.`);
  } catch (error) { console.error(`${String(error)}. Controleer de actuele bronbestanden; geen integratie bij afwijkingen.`); process.exitCode=1; }
}
