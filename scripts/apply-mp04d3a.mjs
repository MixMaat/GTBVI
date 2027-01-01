// Guarded integration: the public source views do not agree on the latest UI.
import { readFileSync, writeFileSync, renameSync, unlinkSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const target = 'src/services/multiplayer/online.ts';
const marker = '// MP-04d3a: optional passive network probe';
const edits = [
  ["import type { MatchTelemetrySample } from './match-telemetry';", `${marker}\nimport { telemetryDebugEnabled, type MatchTelemetrySample } from './match-telemetry';\nimport { SprintNetworkProbe } from './sprint-network-probe';`],
  ["  realtime?: Pick<LobbyRealtimeOptions, 'identify' | 'socketFactory' | 'timers'>;", "  realtime?: Pick<LobbyRealtimeOptions, 'identify' | 'socketFactory' | 'timers'>;\n  sprintNetwork?: SprintNetworkProbe;"],
  ["onTelemetry?: (sample: MatchTelemetrySample) => void): () => void {\n    let stopped = false;\n    const rt = this.options.realtime;", "onTelemetry?: (sample: MatchTelemetrySample) => void): () => void {\n    let stopped = false;\n    const network = this.options.sprintNetwork?.begin(telemetryDebugEnabled());\n    const rt = this.options.realtime;"],
  ["      ...(onTelemetry ? { onTelemetry } : {}),", "      ...(network ? { onTelemetry: (sample: MatchTelemetrySample) => {\n        network.observeTelemetry(sample.sender, sample.at);\n        onTelemetry?.(sample);\n      } } : onTelemetry ? { onTelemetry } : {}),"],
  ["    return () => { stopped = true; poller.stop(); realtime?.stop(); };\n  }\n  private async rpc", "    return () => { stopped = true;\n      try { poller.stop(); realtime?.stop(); } finally { this.options.sprintNetwork?.end(network); }\n    };\n  }\n  private async rpc"],
  ["  const rpcFetch = identity.fetchRpc;", "  const sprintNetwork = game === 'sprint8' ? new SprintNetworkProbe() : undefined;\n  const rpcFetch = sprintNetwork ? sprintNetwork.wrapFetch(identity.fetchRpc) : identity.fetchRpc;"],
  ["    backend: new SupabaseLobby({ url, publicKey, accessToken, game, onWatchError, fetcher: rpcFetch,", "    backend: new SupabaseLobby({ url, publicKey, accessToken, game, onWatchError, fetcher: rpcFetch,\n      ...(sprintNetwork ? { sprintNetwork } : {}),"],
];
const count = (s, part) => s.split(part).length - 1;
function need(s, values, file) {
  for (const value of values) if (!s.includes(value)) throw Error(`Voorwaarde ontbreekt in ${file}: ${value.slice(0,100)}`);
}
export function applyEdits(root, check = false) {
  const read = file => readFileSync(resolve(root,file),'utf8').replace(/\r\n/g,'\n');
  if (JSON.parse(read('package.json')).version !== '2.0.1') throw Error('Onverwachte versie.');
  for (const file of ['src/ui/sprint8-view.ts','src/ui/multiplayer-sprint.ts']) {
    const s = read(file);
    need(s, ['// MP-04d2: Sprint 8 never creates or draws road traffic'], file);
    if (/\b(?:createOncomingTraffic|roadTrafficAllowed|traffic\s*\.)|oncoming-traffic|road-traffic/.test(s)) throw Error(`Onverwachte verkeerscode in ${file}`);
  }
  need(read('src/ui/multiplayer-sprint.ts'), ['telemetry?: PresentationTelemetry','telemetry?.select(b,','rivalInfo.dataset.source = displaySource','timer=setTimeout(()=>void tick(),500);'], 'multiplayer-sprint.ts');
  need(read('src/ui/lobby-screen.ts'), ['new PresentationTelemetry(','sample => telemetry.accept(sample, performance.now())','r.players.map(p => p.id), onTelemetry'], 'lobby-screen.ts');
  need(read('src/services/multiplayer/lobby-realtime.ts'), ['this.telemetryOrder?.accept(p.payload, uid)','this.o.onTelemetry?.(sample)'], 'lobby-realtime.ts');
  need(read('src/services/multiplayer/match-telemetry.ts'), ['export function telemetryDebugEnabled()'], 'match-telemetry.ts');
  need(read('src/services/multiplayer/sprint-network-probe.ts'), ['export class SprintNetworkProbe','wrapFetch(fetcher: typeof fetch)'], 'sprint-network-probe.ts');
  read('tests/multiplayer/mp04d3a-network.test.ts');
  const path = resolve(root,target), original = readFileSync(path,'utf8');
  let s = original.replace(/\r\n/g,'\n');
  need(s, ['() => MATCH_STATUS_POLL_MS','const response = await (o.fetcher ?? fetch)(new URL(\'/rest/v1/rpc/gtb_lobby_v1\', url)', "const response = await rpcFetch(new URL('/rest/v1/rpc/gtb_sprint_match_v1', url)", "p_command: command", "p_sample: sample"], target);
  if (s.includes(marker)) {
    for (const [,after] of edits) if (count(s,after) !== 1) throw Error(`Onvolledige MP-04d3a-integratie: ${after.slice(0,100)}`);
    return 0;
  }
  for (const [before,after] of edits) {
    if (count(s,before) !== 1 || s.includes(after)) throw Error(`Bronanker niet uniek of ontbreekt: ${before.slice(0,100)}`);
    s = s.replace(before, () => after);
  }
  if (readFileSync(path,'utf8') !== original) throw Error('Bron tussentijds gewijzigd.');
  if (check) return 1;
  const temp = path + '.mp04d3a.tmp';
  try {
    writeFileSync(temp,original.includes('\r\n') ? s.replace(/\n/g,'\r\n') : s,{encoding:'utf8',flag:'wx'});
  } catch (e) { throw e; }
  try {
    if (readFileSync(path,'utf8') !== original) throw Error('Bron tussentijds gewijzigd.');
    renameSync(temp,path);
  } catch (e) { try { unlinkSync(temp); } catch { /* retain original */ } throw e; }
  return 1;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { const check = process.argv.includes('--check'); const n = applyEdits(process.cwd(),check); console.log(`MP-04d3a: ${n} bestaand bestand ${check ? 'gereed voor wijziging (niets geschreven)' : 'gewijzigd'}.`); }
  catch (error) { console.error(String(error)); process.exitCode = 1; }
}
