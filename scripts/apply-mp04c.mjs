// MP-04c: guarded integration with MP-04b. Run from repository root.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const edits = {
  "src/services/multiplayer/lobby-realtime.ts": [
    [
      "import { lobbyTimers, type LobbyTimers } from './lobby-poller';",
      "import { lobbyTimers, type LobbyTimers } from './lobby-poller';\nimport { MATCH_HINT_EVENT, MatchHintOrder, matchTopic } from './match-realtime';"
    ],
    [
      "  onFallback: () => void;",
      "  onFallback: () => void;\n  // MP-04c: optional match-scoped receive-only channel.\n  matchStart?: number;\n  onJoined?: () => void;"
    ],
    [
      "  constructor(private readonly o: LobbyRealtimeOptions) { this.timers = o.timers ?? lobbyTimers; }",
      "  private readonly matchOrder: MatchHintOrder | undefined;\n  constructor(private readonly o: LobbyRealtimeOptions) {\n    this.timers = o.timers ?? lobbyTimers;\n    this.matchOrder = o.matchStart === undefined ? undefined : new MatchHintOrder(o.matchStart);\n  }"
    ],
    [
      "const topic = lobbyTopic(this.o.code, uid);",
      "const topic = this.o.matchStart === undefined ? lobbyTopic(this.o.code, uid) : matchTopic(this.o.code, this.o.matchStart, uid);"
    ],
    [
      "          }, 20_000);\n          return;",
      "          }, 20_000);\n          this.o.onJoined?.();\n          return;"
    ],
    [
      "if (joined && msg.event === 'broadcast' && p.type === 'broadcast' && p.event === LOBBY_HINT_EVENT && object(p.payload) && p.payload.v === 1) {",
      "if (joined && msg.event === 'broadcast' && p.type === 'broadcast' && object(p.payload) &&\n            (this.matchOrder ? p.event === MATCH_HINT_EVENT && this.matchOrder.accept(p.payload) : p.event === LOBBY_HINT_EVENT && p.payload.v === 1)) {"
    ]
  ],
  "src/services/multiplayer/online.ts": [
    [
      "import { LobbyPoller, lobbyPollDelay } from './lobby-poller';",
      "import { LobbyPoller, lobbyPollDelay } from './lobby-poller';\nimport { MATCH_STATUS_POLL_MS } from './match-realtime';"
    ],
    [
      "  private async rpc(code: string, command: Command | { type: 'read' }): Promise<Reply> {",
      "  // MP-04c: status checks never issue a join, start or gameplay command.\n  watchMatch(code: string, start: number, listener: (reply: Reply) => void): () => void {\n    let stopped = false;\n    const rt = this.options.realtime;\n    const poller = new LobbyPoller(async () => {\n      const reply = await this.rpc(code, { type: 'read' }, true);\n      if (!stopped) listener(reply);\n    }, () => MATCH_STATUS_POLL_MS, rt?.timers);\n    const realtime = rt ? new LobbyRealtime({\n      url: this.options.url, publicKey: this.options.publicKey, code, matchStart: start,\n      accessToken: this.options.accessToken, identify: rt.identify,\n      ...(rt.socketFactory ? { socketFactory: rt.socketFactory } : {}),\n      ...(rt.timers ? { timers: rt.timers } : {}),\n      onHint: () => poller.wake(), onJoined: () => poller.wake(), onFallback: () => poller.wake(),\n    }) : undefined;\n    poller.start();\n    realtime?.start();\n    return () => { stopped = true; poller.stop(); realtime?.stop(); };\n  }\n  private async rpc(code: string, command: Command | { type: 'read' }, matchStatus = false): Promise<Reply> {"
    ],
    [
      "    const receivedAt = performance.now();\n    validateLobbyReply(reply, code, this.options.game);",
      "    const receivedAt = performance.now();\n    // Only the status watcher may receive an authoritative room rejection.\n    // HTTP failures, malformed data and other callers retain their old behaviour.\n    if (matchStatus && command.type === 'read' && reply && reply.room === null && Number.isSafeInteger(reply.now) &&\n        typeof reply.error === 'string' && ['Kamer niet gevonden.', 'Je bent geen deelnemer.', 'Kamer hoort bij een ander spel.'].includes(reply.error)) return reply;\n    validateLobbyReply(reply, code, this.options.game);"
    ],
    [
      "    if (reply.room) this.observeServerTime(code, reply.now, sentAt, receivedAt);",
      "    if (reply.room && !matchStatus) this.observeServerTime(code, reply.now, sentAt, receivedAt);"
    ]
  ],
  "src/ui/online-match-safety.ts": [
    [
      "  read: () => Promise<Reply>;",
      "  read: () => Promise<Reply>;\n  // MP-04c: authoritative reads triggered by match hints or fallback polling.\n  watchStatus?: (listener: (reply: Reply) => void) => () => void;"
    ],
    [
      "  let safety: MatchSafety | undefined;",
      "  let safety: MatchSafety | undefined;\n  let offStatus: (() => void) | undefined;"
    ],
    [
      "    monitor = undefined;\n    doc.removeEventListener",
      "    monitor = undefined;\n    const off = offStatus; offStatus = undefined; off?.();\n    doc.removeEventListener"
    ],
    [
      "    try { stop(); } finally { o.onAbort?.();",
      "    if (closed) return;\n    try { stop(); } finally { o.onAbort?.();"
    ],
    [
      "      if (closed) fn(); else cleanup = fn;",
      "      if (closed) fn(); else {\n        cleanup = fn;\n        if (safety.state === 'active' && o.watchStatus) {\n          const off = o.watchStatus(status => {\n            if (closed || safety?.state !== 'active') return;\n            if (!sameOnlineMatch(o.room, status, o.id)) fail('Wedstrijdkamer is door de server gewijzigd.');\n          });\n          if (closed || safety.state !== 'active') off(); else offStatus = off;\n        }\n      }"
    ]
  ],
  "src/ui/lobby-screen.ts": [
    [
      "read: () => online.backend.readMatch(r.code), onServerTime:",
      "read: () => online.backend.readMatch(r.code), watchStatus: listener => online.backend.watchMatch(r.code, r.startsAt!, listener), onServerTime:"
    ]
  ]
};
export function applyEdits(root) {
  if (JSON.parse(readFileSync(resolve(root,'package.json'),'utf8')).version !== '2.0.1') throw Error('Onverwachte GTBVI-versie.');
  for (const p of ['src/services/multiplayer/match-realtime.ts','tests/multiplayer/mp04c-match-realtime.test.ts'])
    if (!existsSync(resolve(root,p))) throw Error('Ontbrekend bestand: '+p);
  const files = Object.entries(edits).map(([name,replacements])=>{
    const path=resolve(root,name), original=readFileSync(path,'utf8'), eol=original.includes('\r\n')?'\r\n':'\n';
    let source=original.replace(/\r\n/g,'\n');
    if (name.endsWith('/online.ts') && (!source.includes('// MP-04b: hints wake') || !source.includes('serverNow(code: string)'))) throw Error('MP-04b/04a integratie ontbreekt.');
    if (replacements.every(([,after])=>source.includes(after))) return {path,original,changed:original};
    if (replacements.some(([,after])=>source.includes(after))) throw Error('Gedeeltelijke MP-04c integratie: '+name);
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
  try {console.log('MP-04c: '+applyEdits(process.cwd())+' bestaande bestanden gewijzigd. Controleer git diff en laat CI testen.');}
  catch(e){console.error(String(e));process.exitCode=1;}
}
