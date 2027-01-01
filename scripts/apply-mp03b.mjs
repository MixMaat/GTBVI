// Run once from the GTBVI repository root, after extracting MP-03b.
// This uses exact, unique source anchors instead of replacing potentially newer
// complete files. All anchors are checked before either existing file is written.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const edits = {
  'src/services/multiplayer/online.ts': [
    ["import { LobbySession, type LobbySessionSnapshot } from './session';",
     "import { LobbySession, validateLobbyReply, type LobbySessionSnapshot } from './session';"],
    ["  private async rpc(code: string, command: Command | { type: 'read' }): Promise<Reply> {",
     "  // MP-03b: fresh read before opening a specific match; no join or reset.\n  async readMatch(code: string): Promise<Reply> {\n    const reply = await this.rpc(code, { type: 'read' });\n    validateLobbyReply(reply, code, this.options.game);\n    return reply;\n  }\n  private async rpc(code: string, command: Command | { type: 'read' }): Promise<Reply> {"],
  ],
  'src/ui/lobby-screen.ts': [
    ["import type { MatchSample } from '../services/multiplayer/sprint-match';",
     "import { MATCH_SECONDS, type MatchSample } from '../services/multiplayer/sprint-match';\nimport type { MatchSafety } from '../services/multiplayer/match-safety';\nimport { mountOnlineMatch } from './online-match-safety';"],
    ["const online = onlineLobby(o.game, e => { msg.textContent = String(e); });",
     "const online = onlineLobby(o.game, e => { msg.textContent = String(e); });\n    // MP-03b: one local safety lifecycle for all online games, not local test rooms.\n    const mountProtected = (r: Room, run: (safety: MatchSafety | null, confirm: () => Promise<void>) => () => void, allowCountdown = false) =>\n      local ? run(null, async () => {}) : mountOnlineMatch({ room: r, id, trainer: o.trainer,\n        read: () => online.backend.readMatch(r.code), notify: text => { msg.textContent = text; }, onAbort: () => { body.replaceChildren(); }, allowCountdown }, run);"],
    ["matchStop=mountChase(body,r,id,local?localChase(id,r.host):online.chase,o.sample,o.lease?.('sim')??null,",
     "matchStop=mountProtected(r, safety=>mountChase(body,r,id,local?localChase(id,r.host):safety!.wrap(online.chase),o.sample,safety?safety.attachLease(o.lease?.('sim')??null):o.lease?.('sim')??null,"],
    ["},o.audio); }catch(e){msg.textContent=String(e);matchStop=()=>{};}return;",
     "},o.audio)); }catch(e){msg.textContent=String(e);matchStop=()=>{};}return;"],
    ["matchStop=mountCoop(body,room,id,local?localCoop(id,room.host):online.coop,o.sample,o.lease?.(roleFor(room,id)==='cadence'?'erg':'sim')??null,o.trainer()==='simulator'?o.simulator:undefined,o.back,o.audio);",
     "const r=room; matchStop=mountProtected(r,safety=>mountCoop(body,r,id,local?localCoop(id,r.host):safety!.wrap(online.coop),o.sample,safety?safety.attachLease(o.lease?.(roleFor(r,id)==='cadence'?'erg':'sim')??null):o.lease?.(roleFor(r,id)==='cadence'?'erg':'sim')??null,o.trainer()==='simulator'?o.simulator:undefined,o.back,o.audio));"],
    ["matchStop = mountMultiplayerSprint(body, room, id, online.exchange, o.sample,",
     "const r=room; matchStop = mountProtected(r, (safety, confirm)=>mountMultiplayerSprint(body, r, id, safety!.wrap(online.exchange, reply=>reply.now>=r.startsAt!+MATCH_SECONDS*1000, confirm), o.sample,"],
    ["riderId(o.rider), o.trainer); } catch (e) { msg.textContent = 'Wedstrijd starten mislukt: '",
     "riderId(o.rider), o.trainer), true); } catch (e) { msg.textContent = 'Wedstrijd starten mislukt: '"],
  ],
};

export function applyEdits(root) {
  const version = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')).version;
  if (version !== '2.0.1') throw Error('Onverwachte GTBVI-versie: ' + version);
  for (const p of ['src/services/multiplayer/match-safety.ts','src/ui/online-match-safety.ts','tests/multiplayer/mp03b-match-safety.test.ts']) {
    if (!existsSync(resolve(root,p))) throw Error('Ontbrekend patchbestand: ' + p);
  }
  const files = Object.entries(edits).map(([name,replacements]) => {
    const path = resolve(root,name);
    const original = readFileSync(path,'utf8');
    const eol = original.includes('\r\n') ? '\r\n' : '\n';
    let source = original.replace(/\r\n/g,'\n');
    if (name.endsWith('/online.ts') && !source.includes("import { OnlineIdentity, type IdentityOptions } from './identity';")) {
      throw Error('MP-03a ontbreekt of online.ts wijkt af; niets aangepast.');
    }
    if (source.includes('// MP-03b:')) {
      if (!replacements.every(([,after])=>source.includes(after))) throw Error('MP-03b-markering gevonden, maar integratie wijkt af: '+name);
      return {path, original, changed: original};
    }
    for (const [before,after] of replacements) {
      if (source.split(before).length !== 2) throw Error('Bronanker ontbreekt of is niet uniek in '+name+': '+before.slice(0,100)+'; niets aangepast.');
      source = source.replace(before,after);
    }
    return {path, original, changed: source.replace(/\n/g,eol)};
  });
  // Refuse to overwrite files if any source changed during validation.
  for (const f of files) if (readFileSync(f.path,'utf8') !== f.original) throw Error('Bronbestand tussentijds gewijzigd: '+f.path);
  const written=[];
  try { for(const f of files) if (f.original!==f.changed) { written.push(f);writeFileSync(f.path,f.changed,'utf8'); } }
  catch(e) { for(const f of written) writeFileSync(f.path,f.original,'utf8'); throw e; }
  return written.length;
}
if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try { console.log('MP-03b: '+applyEdits(process.cwd())+' bestaande bestanden gewijzigd. Controleer git diff en laat CI testen.'); }
  catch(e) { console.error(String(e)); process.exitCode=1; }
}
