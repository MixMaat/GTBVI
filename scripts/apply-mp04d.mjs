// MP-04d: guarded integration with MP-04c. Run from repository root.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const edits = {
  "src/services/multiplayer/lobby-realtime.ts": [
    [
      "import { MATCH_HINT_EVENT, MatchHintOrder, matchTopic } from './match-realtime';",
      "import { MATCH_HINT_EVENT, MatchHintOrder, matchTopic } from './match-realtime';\nimport { MATCH_TELEMETRY_EVENT, MatchTelemetryOrder, telemetryDebugEnabled, type MatchTelemetrySample } from './match-telemetry';"
    ],
    [
      "  matchStart?: number;\n  onJoined?: () => void;",
      "  matchStart?: number;\n  onJoined?: () => void;\n  telemetryPeers?: readonly string[];\n  onTelemetry?: (sample: MatchTelemetrySample) => void;"
    ],
    [
      "  private readonly matchOrder: MatchHintOrder | undefined;",
      "  private readonly matchOrder: MatchHintOrder | undefined;\n  private readonly telemetryOrder: MatchTelemetryOrder | undefined;\n  private readonly telemetryDebug: boolean;"
    ],
    [
      "    this.matchOrder = o.matchStart === undefined ? undefined : new MatchHintOrder(o.matchStart);",
      "    this.matchOrder = o.matchStart === undefined ? undefined : new MatchHintOrder(o.matchStart);\n    this.telemetryOrder = o.matchStart !== undefined && o.telemetryPeers ? new MatchTelemetryOrder(o.matchStart, o.telemetryPeers) : undefined;\n    this.telemetryDebug = !!this.telemetryOrder && telemetryDebugEnabled();"
    ],
    [
      "    this.stopped = true;\n    this.clearConnection();",
      "    this.stopped = true;\n    this.clearConnection();\n    if (this.telemetryDebug) console.info('[GTBVI MP-04d] summary', this.telemetryOrder?.snapshot());"
    ],
    [
      "        if (joined && msg.event === 'broadcast' && p.type === 'broadcast' && object(p.payload) &&\n            (this.matchOrder ? p.event === MATCH_HINT_EVENT && this.matchOrder.accept(p.payload) : p.event === LOBBY_HINT_EVENT && p.payload.v === 1)) {",
      "        // Telemetry is deliberately separate from status hints: never wake RPC,\n        // mark the connection proven, advance safety/clock or modify game state.\n        if (joined && msg.event === 'broadcast' && p.type === 'broadcast' && p.event === MATCH_TELEMETRY_EVENT) {\n          const sample = this.telemetryOrder?.accept(p.payload, uid);\n          if (sample) {\n            const stats = this.telemetryOrder!.snapshot();\n            if (this.telemetryDebug && (stats.accepted === 1 || stats.accepted % 30 === 0)) console.info('[GTBVI MP-04d] received', stats);\n            try { this.o.onTelemetry?.(sample); } catch { /* diagnostic subscriber cannot affect status */ }\n          }\n          return;\n        }\n        if (joined && msg.event === 'broadcast' && p.type === 'broadcast' && object(p.payload) &&\n            (this.matchOrder ? p.event === MATCH_HINT_EVENT && this.matchOrder.accept(p.payload) : p.event === LOBBY_HINT_EVENT && p.payload.v === 1)) {"
    ]
  ],
  "src/services/multiplayer/online.ts": [
    [
      "import { MATCH_STATUS_POLL_MS } from './match-realtime';",
      "import { MATCH_STATUS_POLL_MS } from './match-realtime';\nimport type { MatchTelemetrySample } from './match-telemetry';"
    ],
    [
      "  watchMatch(code: string, start: number, listener: (reply: Reply) => void): () => void {",
      "  watchMatch(code: string, start: number, listener: (reply: Reply) => void, telemetryPeers?: readonly string[], onTelemetry?: (sample: MatchTelemetrySample) => void): () => void {"
    ],
    [
      "      onHint: () => poller.wake(), onJoined: () => poller.wake(), onFallback: () => poller.wake(),",
      "      ...(telemetryPeers ? { telemetryPeers } : {}),\n      ...(onTelemetry ? { onTelemetry } : {}),\n      onHint: () => poller.wake(), onJoined: () => poller.wake(), onFallback: () => poller.wake(),"
    ]
  ],
  "src/ui/lobby-screen.ts": [
    [
      "watchStatus: listener => online.backend.watchMatch(r.code, r.startsAt!, listener), onServerTime:",
      "watchStatus: listener => online.backend.watchMatch(r.code, r.startsAt!, listener, r.players.map(p => p.id)), onServerTime:"
    ]
  ]
};
export function applyEdits(root) {
  if (JSON.parse(readFileSync(resolve(root,'package.json'),'utf8')).version !== '2.0.1') throw Error('Onverwachte GTBVI-versie.');
  for (const p of ['src/services/multiplayer/match-telemetry.ts','tests/multiplayer/mp04d-match-telemetry.test.ts'])
    if (!existsSync(resolve(root,p))) throw Error('Ontbrekend bestand: '+p);
  const files = Object.entries(edits).map(([name,replacements])=>{
    const path=resolve(root,name), original=readFileSync(path,'utf8'), eol=original.includes('\r\n')?'\r\n':'\n';
    let source=original.replace(/\r\n/g,'\n');
    if (replacements.every(([,after])=>source.includes(after))) return {path,original,changed:original};
    if (replacements.some(([,after])=>source.includes(after))) throw Error('Gedeeltelijke MP-04d integratie: '+name);
    for (const [before,after] of replacements) {
      if (source.split(before).length!==2) throw Error('Bronanker ontbreekt of niet uniek: '+name+' / '+before.slice(0,100)+'; niets aangepast.');
      source=source.replace(before,after);
    }
    return {path,original,changed:source.replace(/\n/g,eol)};
  });
  for (const f of files) if (readFileSync(f.path,'utf8')!==f.original) throw Error('Bronbestand tussentijds gewijzigd: '+f.path);
  const written=[];
  try { for (const f of files) if(f.original!==f.changed) {written.push(f);writeFileSync(f.path,f.changed,'utf8');} }
  catch(e) {for(const f of written)writeFileSync(f.path,f.original,'utf8');throw e;}
  return written.length;
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try {console.log('MP-04d: '+applyEdits(process.cwd())+' bestaande bestanden gewijzigd. Controleer git diff en laat CI testen.');}
  catch(e){console.error(String(e));process.exitCode=1;}
}
