// Exact, unique anchors; no replacement of entire existing files.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const edits = {
  'src/services/multiplayer/online.ts': [
    ["import { validateVaultReply } from './vault-wire';", "import { validateVaultReply } from './vault-wire';\nimport { ServerClock, type ServerClockReading } from './server-clock';"],
    ["  private readonly sessions = new Map<string, LobbySession>();", "  private readonly sessions = new Map<string, LobbySession>();\n  // MP-04a: per-room time observations, independent of game type.\n  private readonly clocks = new Map<string, ServerClock>();\n  observeServerTime(code: string, server: number, sent: number, received: number): void {\n    if (!validCode(code)) return;\n    let clock = this.clocks.get(code);\n    if (!clock) { clock = new ServerClock(); this.clocks.set(code, clock); }\n    clock.observe(server, sent, received);\n  }\n  clockReading(code: string): ServerClockReading | null { return this.clocks.get(code)?.reading() ?? null; }\n  serverNow(code: string): number | null { return this.clocks.get(code)?.serverNow() ?? null; }"],
    ["    const response = await (o.fetcher ?? fetch)(new URL('/rest/v1/rpc/gtb_lobby_v1', url), {", "    const sentAt = performance.now();\n    const response = await (o.fetcher ?? fetch)(new URL('/rest/v1/rpc/gtb_lobby_v1', url), {"],
    ["    const reply = await response.json() as Reply;\n    return reply;", "    const reply = await response.json() as Reply;\n    const receivedAt = performance.now();\n    validateLobbyReply(reply, code, this.options.game);\n    if (reply.room) this.observeServerTime(code, reply.now, sentAt, receivedAt);\n    return reply;"],
  ],
  'src/services/multiplayer/match-safety.ts': [
    ["  onTrip: (reason: MatchSafetyReason) => void;", "  onTrip: (reason: MatchSafetyReason) => void;\n  // MP-04a: observe time only after the existing freshness checks.\n  onServerTime?: (server: number, sent: number, received: number) => void;"],
    ["    if (this.peers.length && this.peers.every(fresh)) {\n      const oldest = Math.min(...this.peers.map(id => sampleTime(reply.players, id)!));\n      this.lastPeer = received - deliveryAge - (reply.now - oldest);\n    }", "    if (this.peers.length && this.peers.every(fresh)) {\n      const oldest = Math.min(...this.peers.map(id => sampleTime(reply.players, id)!));\n      this.lastPeer = received - deliveryAge - (reply.now - oldest);\n    }\n    if (this.check()) this.o.onServerTime?.(reply.now, requested, received);"],
  ],
  'src/ui/online-match-safety.ts': [
    ["  onAbort?: () => void;", "  onAbort?: () => void;\n  // MP-04a: same monotonic clock source as the existing safety checks.\n  onServerTime?: (server: number, sent: number, received: number) => void;"],
    ["        onTrip: reason => fail(reasons[reason]),", "        onTrip: reason => fail(reasons[reason]),\n        ...(o.onServerTime ? { onServerTime: o.onServerTime } : {}),"],
  ],
  'src/ui/lobby-screen.ts': [
    ["const online = onlineLobby(o.game, e => { msg.textContent = String(e); });", "const online = onlineLobby(o.game, e => { msg.textContent = String(e); });\n    // MP-04a: local test lobbies keep the existing clock. Online starts never use local wall time.\n    const gameNow = () => local ? Date.now()+offset : online.backend.serverNow(code) ?? 0;"],
    ["read: () => online.backend.readMatch(r.code), notify:", "read: () => online.backend.readMatch(r.code), onServerTime: (server, sent, received) => online.backend.observeServerTime(r.code, server, sent, received), notify:"],
    ["r.startsAt > Date.now() + offset", "r.startsAt > gameNow()"],
    ["(r.startsAt-Date.now()-offset)", "(r.startsAt-gameNow())"],
    ["if(o.game==='vluchten' && room?.startsAt!=null && Date.now()+offset>=room.startsAt", "if(o.game==='vluchten' && room?.startsAt!=null && gameNow()>=room.startsAt"],
    ["if(roles && room?.startsAt!=null && Date.now()+offset>=room.startsAt", "if(roles && room?.startsAt!=null && gameNow()>=room.startsAt"],
    ["()=>Date.now()+offset,o.trainer()", "gameNow,o.trainer()"],
    ["() => Date.now()+offset, () =>", "gameNow, () =>"],
    ["(Number(c.dataset.countdown)-Date.now()-offset)", "(Number(c.dataset.countdown)-gameNow())"],
  ],
};
export function applyEdits(root) {
  if (JSON.parse(readFileSync(resolve(root,'package.json'),'utf8')).version !== '2.0.1') throw Error('Onverwachte GTBVI-versie.');
  for (const p of ['src/services/multiplayer/server-clock.ts','tests/multiplayer/mp04a-server-clock.test.ts']) if (!existsSync(resolve(root,p))) throw Error('Ontbrekend bestand: '+p);
  const files = Object.entries(edits).map(([name,replacements])=>{
    const path=resolve(root,name), original=readFileSync(path,'utf8'), eol=original.includes('\r\n')?'\r\n':'\n';
    let source=original.replace(/\r\n/g,'\n');
    if (source.includes('// MP-04a:')) {
      if (!replacements.every(([,after])=>source.includes(after))) throw Error('MP-04a integratie wijkt af: '+name);
      return {path,original,changed:original};
    }
    if (name.endsWith('/online.ts') && !source.includes('async readMatch(code: string)')) throw Error('MP-03b ontbreekt.');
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
  try {console.log('MP-04a: '+applyEdits(process.cwd())+' bestaande bestanden gewijzigd. Controleer git diff en laat CI testen.');}
  catch(e){console.error(String(e));process.exitCode=1;}
}
