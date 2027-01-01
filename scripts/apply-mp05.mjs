// Guarded edits to the existing lobby; no gameplay, worker or database writes.
import { readFileSync, writeFileSync, renameSync, unlinkSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const prep = `let outgoing = cmd;
      let candidate: (PreparedMatch & {selection: string}) | undefined;
      if (!local && (cmd.type === 'create' || cmd.type === 'join' || cmd.type === 'start' || (cmd.type === 'ready' && cmd.ready))) {
        if (matchStop) return;
        const preparing = cmd.type === 'start' || cmd.type === 'ready';
        const snapshot = preparing ? room : null;
        if (preparing && (!snapshot || snapshot.players.length < 2)) throw Error('Wacht op de andere speler voordat je je gereed meldt.');
        compatibility.textContent = 'GTBVI-versie en spelbestanden controleren…';
        const check = await checkMultiplayerDownloads({game:o.game, ...(snapshot ? {room:snapshot} : {}), ...(o.rider !== undefined ? {appearance:o.rider} : {}), signal:downloadAbort.signal, notify:text => { if (!closed) compatibility.textContent=text; }});
        if (closed || matchStop) return;
        if (snapshot) {
          if (room !== snapshot || !check.selection) throw Error('De kamer is gewijzigd. Probeer opnieuw.');
          const peers = peerIds(snapshot.players);
          candidate = {code:snapshot.code, build:check.build, peers, selection:check.selection};
          if (cmd.type === 'start' && (!preparedFor(prepared, snapshot) || prepared?.build !== candidate.build || prepared?.selection !== candidate.selection)) throw Error('Niet alle spelers zijn gereed met dezelfde GTBVI-build. Laat iedereen zich opnieuw gereed melden.');
          outgoing = Object.assign({}, cmd, {clientBuild:check.build, clientPeers:peers});
        }
        compatibility.textContent = 'GTBVI-build ' + check.build.slice(0,8) + ' · ' + (snapshot ? 'spelbestanden gereed' : 'versie gecontroleerd');
      }
      if (closed) return;
      const reply = await backend.request(code,outgoing);
      if (!closed && candidate) {
        if (reply.room?.players.find(p=>p.id===id)?.clientBuild !== candidate.build) throw Error('De server heeft de MP-05-buildcontrole niet bevestigd. Controleer de SQL-installatie en meld je opnieuw gereed.');
        prepared = candidate;
      } else if (cmd.type === 'ready' && !cmd.ready || cmd.type === 'leave' || cmd.type === 'trainer' || cmd.type === 'settings') prepared = undefined;`;

export const edits = {
  'src/services/multiplayer/lobby.ts': [
    ['rider?: string; trainer: Trainer; ready: boolean }', 'rider?: string; trainer: Trainer; ready: boolean; clientBuild?: string | null }'],
  ],
  'src/ui/lobby-screen.ts': [
    ["import { riderBadge, riderId } from './rider-choice';", "import { riderBadge, riderId } from './rider-choice';\nimport { checkMultiplayerDownloads, matchDownloadSelection } from './multiplayer-download-check'; // MP-05\nimport { peerIds, preparedFor, type PreparedMatch } from '../services/multiplayer/match-downloads';"],
    ['  let matchStop: (() => void) | undefined;', '  let matchStop: (() => void) | undefined;\n  const downloadAbort = new AbortController();\n  let prepared: (PreparedMatch & {selection: string}) | undefined;'],
    ["const msg = node('p', ''); msg.setAttribute('role','status'); const body = node('div','');", "const msg = node('p', ''); msg.setAttribute('role','status'); const body = node('div','');\n    const compatibility = node('p',''); compatibility.setAttribute('role','status');\n    const assertPrepared = (r: Room) => {\n      if (!preparedFor(prepared, r) || prepared?.selection !== matchDownloadSelection(o.game,r,o.rider)) throw Error('Wedstrijd niet voorbereid voor deze GTBVI-build. Kies TERUG en meld je in een nieuwe kamer gereed.');\n    };"],
    ["      local ? run(null, async () => {}) : mountOnlineMatch({ room: r, id, trainer: o.trainer,", "      local ? run(null, async () => {}) : (assertPrepared(r), mountOnlineMatch({ room: r, id, trainer: o.trainer,"],
    ['allowCountdown }, run);', 'allowCountdown }, run));'],
    ["mode, msg, body, button('← TERUG', o.back)", "mode, compatibility, msg, body, button('← TERUG', o.back)"],
    ["if (r.startsAt !== null && o.game === 'sprint8') { return; }", "if (!local && riderId(me.rider) !== riderId(o.rider)) body.append(node('p', 'Let op: serverprofiel gebruikt ' + riderId(me.rider) + ' in plaats van jouw keuze ' + riderId(o.rider) + '.'));\n      if (r.startsAt !== null && o.game === 'sprint8') { return; }"],
    ['const reply = await backend.request(code,cmd);', prep],
    ["catch(e) { if (!closed) msg.textContent = String(e); } finally { busy = false; } };", "catch(e) { if (!closed) { msg.textContent = String(e); if (!local && (cmd.type === 'create' || cmd.type === 'join' || cmd.type === 'start' || (cmd.type === 'ready' && cmd.ready))) compatibility.textContent = String(e); } } finally { busy = false; } };"],
    ['onLeave() { closed = true; matchStop?.();', 'onLeave() { closed = true; downloadAbort.abort(); prepared = undefined; matchStop?.();'],
  ],
};
const normalize = s => s.replace(/\r\n/g, '\n');
const count = (s,p) => s.split(p).length-1;
function replaceOnce(s,a,b,file) { if(count(s,a)!==1) throw Error(`${file}: bronanker ontbreekt/niet uniek: ${a.slice(0,100)}`); return s.replace(a,()=>b); }
export function applyEdits(root, check=false) {
  const read = f => normalize(readFileSync(resolve(root,f),'utf8'));
  if (JSON.parse(read('package.json')).version !== '2.0.1') throw Error('Onverwachte packageversie.');
  const need = (f, anchors) => { const s=read(f); for(const a of anchors) if(!s.includes(a)) throw Error(`${f}: voorwaarde ontbreekt: ${a}`); };
  need('src/services/multiplayer/match-safety.ts',['rejectServerMatch(): void','MATCH_REPLY_LIMIT_MS = 3000','MATCH_PEER_LIMIT_MS = 5000']);
  need('src/services/multiplayer/online.ts',['matchRpcRejection','p_command: command','MULTIPLAYER_PROTOCOL']);
  need('src/services/multiplayer/protocol.ts',['MULTIPLAYER_PROTOCOL = 1']);
  need('src/ui/lobby-screen.ts',['safety!.wrap(online.exchange','safety!.wrap(online.coop','safety!.wrap(online.chase','const telemetry = new PresentationTelemetry','if (busy || closed) return; busy = true;']);
  need('src/services/downloads/manager.ts',['export function askWorker','localPaths?: string[]','GTBVI_STATUS']);
  need('public/sw.js',['GTBVI_STATUS','localPaths','const file = FILES.get(url);','if (!file) return;','fetchVerified','__DOWNLOAD_MANIFEST__']);
  need('scripts/stamp-sw.mjs',['download-manifest.json','environment:de-kuip','digest(JSON.stringify(manifest) + workerTemplate).slice(0, 32)']);
  need('src/ui/rider-choice.ts',["'az-female'",'export function riderSheet']);
  need('src/ui/scenery-627.ts',['export function sceneryPreference']);
  need('src/ui/philips-stadion-scene.ts',['eindhoven-sky.webp','eindhoven-psv-crowd-01.webp','alkmaar-az-crowd-01.webp','rotterdam-feyenoord-crowd-01.webp']);
  need('src/assets/scenery/colosseum-layout.json',['italy-roman-crowd-01.webp']);
  need('src/assets/scenery/roubaix-layout.json',['france-cycling-crowd-01.webp']);
  need('src/services/multiplayer/match-downloads.ts',['export function preparedFor']);
  need('src/ui/multiplayer-download-check.ts',['export async function checkMultiplayerDownloads']);
  const changes=[]; let installed=0;
  for (const [file, plan] of Object.entries(edits)) {
    const path=resolve(root,file), original=readFileSync(path,'utf8'); let next=normalize(original);
    if(plan.every(([,b])=>count(next,b)===1)){installed++;continue;}
    if(plan.some(([,b])=>count(next,b)>0)) throw Error(`${file}: gedeeltelijke installatie.`);
    for (const [a,b] of plan) next=replaceOnce(next,a,b,file);
    const tmp=path+'.mp05.tmp', bak=path+'.mp05.bak';
    if(existsSync(tmp)||existsSync(bak)) throw Error(`${file}: tijdelijk bestand of backup bestaat al.`);
    changes.push({path,original,next:original.includes('\r\n')?next.replace(/\n/g,'\r\n'):next,tmp,bak});
  }
  if(installed && changes.length) throw Error('Gedeeltelijke installatie; niets gewijzigd.');
  if(check||!changes.length)return changes.length;
  const created=[], committed=[];
  try {
    for(const c of changes){
      if(readFileSync(c.path,'utf8')!==c.original)throw Error('Bron tussentijds gewijzigd.');
      writeFileSync(c.tmp,c.next,{flag:'wx',encoding:'utf8'});created.push(c.tmp);
      writeFileSync(c.bak,c.original,{flag:'wx',encoding:'utf8'});created.push(c.bak);
    }
    for(const c of changes)if(readFileSync(c.path,'utf8')!==c.original)throw Error('Bron tussentijds gewijzigd.');
    for(const c of changes){renameSync(c.tmp,c.path);committed.push(c);}
  }catch(e){
    for(const c of committed.reverse())try{renameSync(c.bak,c.path);}catch{console.error('Herstel handmatig uit '+c.bak);created.splice(created.indexOf(c.bak),1);}
    for(const p of created)if(existsSync(p))try{unlinkSync(p);}catch{/* preserve */}
    throw e;
  }
  for(const c of changes)try{unlinkSync(c.bak);}catch{console.warn('Verwijder zelf backup: '+c.bak);}
  return changes.length;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{const check=process.argv.includes('--check');const n=applyEdits(process.cwd(),check);console.log(`MP-05: ${n} bestaande bestanden ${check?'gereed (niets geschreven)':'gewijzigd'}.`);}
  catch(e){console.error(String(e));process.exitCode=1;}
}
