// Guarded integration. No network, no SQL execution, no full-file overwrites.
import { readFileSync, writeFileSync, renameSync, unlinkSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const tag = 'MP-04e1';
const normalize = s => s.replace(/\r\n/g, '\n');
const count = (s,p) => s.split(p).length-1;
const sprintThrow = '      throw Error(`Wedstrijdverbinding (${response.status}): ${detail?.message ?? "Onbekende fout"}`);';
const gameError = (kind, label) => [
  '    if(!response.ok)throw Error(`'+label+' verbinding (${response.status})`);',
  `    if(!response.ok){
      const detail = response.status === 400 ? await response.json().catch(() => null) : null;
      const rejection = matchRpcRejection('${kind}', response.status, detail);
      if (rejection) throw rejection;
      throw Error(\`${label} verbinding (\${response.status})\`);
    }`,
];
export const edits = {
  'src/services/multiplayer/online.ts': [
    ["import { SprintNetworkProbe } from './sprint-network-probe';", "import { SprintNetworkProbe } from './sprint-network-probe';\nimport { matchRpcRejection } from './match-rejection'; // MP-04e1"],
    [sprintThrow, `      const rejection = matchRpcRejection('sprint', response.status, detail);\n      if (rejection) throw rejection;\n${sprintThrow}`],
    gameError('coop','Co-op'),
    gameError('chase','Vluchten'),
  ],
  'src/services/multiplayer/match-safety.ts': [
    ["import type { ControlLeaseHandle } from '../../types/game';", "import type { ControlLeaseHandle } from '../../types/game';\nimport { MatchRejectedError } from './match-rejection'; // MP-04e1"],
    ['  get state(): MatchSafetyState { return this.status; }', `  get state(): MatchSafetyState { return this.status; }

  /** A verified room rejection is terminal for this instance, including cleanup RPCs. */
  rejectServerMatch(): void {
    this.terminalSent = true;
    this.trip('match');
  }`],
    ['        try { return await exchange(code, start, ...args); }\n        finally { this.pending = false; }', `        try { return await exchange(code, start, ...args); }
        catch (error) {
          if (error instanceof MatchRejectedError) this.rejectServerMatch();
          throw error;
        }
        finally { this.pending = false; }`],
    ['        return reply;\n      } finally { this.pending = false; }', `        return reply;
      } catch (error) {
        if (error instanceof MatchRejectedError) this.rejectServerMatch();
        throw error;
      } finally { this.pending = false; }`],
  ],
  'src/ui/online-match-safety.ts': [
    ["            if (!sameOnlineMatch(o.room, status, o.id)) fail('Wedstrijdkamer is door de server gewijzigd.');", "            if (!sameOnlineMatch(o.room, status, o.id)) safety.rejectServerMatch(); // MP-04e1"],
  ],
};
// Match complete source lines ignoring indentation only. This avoids dependence on
// cached web whitespace. All non-whitespace content and occurrence counts are checked.
function locate(s, block) {
  const lines=block.split('\n');
  const pattern=lines.map(l=>'[ \\t]*'+l.trimStart().replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('\\n');
  return [...s.matchAll(new RegExp('^'+pattern+'$','gm'))];
}
function replaceBlock(s,before,after,file) {
  const found=locate(s,before);
  if(found.length!==1) throw Error(`${file}: bronanker ontbreekt/niet uniek: ${before.trim().slice(0,100)}`);
  const m=found[0], actualIndent=m[0].match(/^[ \t]*/)[0], expectedIndent=before.match(/^[ \t]*/)[0];
  const delta=actualIndent.length-expectedIndent.length;
  const adjusted=after.split('\n').map(l=>l.trim() ? ' '.repeat(Math.max(0,l.match(/^[ \t]*/)[0].length+delta))+l.trimStart() : l).join('\n');
  return s.slice(0,m.index)+adjusted+s.slice(m.index+m[0].length);
}
function need(s, values, file) { for(const v of values) if(!s.includes(v)) throw Error(`${file}: voorwaarde ontbreekt: ${v}`); }
export function applyEdits(root, check=false) {
  const read=f=>normalize(readFileSync(resolve(root,f),'utf8'));
  if(JSON.parse(read('package.json')).version!=='2.0.1') throw Error('Onverwachte packageversie.');
  const base='src/services/multiplayer/';
  need(read(base+'online.ts'),['// MP-04d3a: optional passive network probe','// MP-04d3b: diagnose a rejected Sprint RPC','this.options.sprintNetwork?.end(network)','() => MATCH_STATUS_POLL_MS',"'/rest/v1/rpc/gtb_sprint_match_v1'","'/rest/v1/rpc/gtb_vault_coop_v1'","'/rest/v1/rpc/gtb_chase_v1'"],'online.ts');
  need(read(base+'match-safety.ts'),['MATCH_REPLY_LIMIT_MS = 3000','MATCH_PEER_LIMIT_MS = 5000','MATCH_CHECK_INTERVAL_MS = 100','try { this.release(); } finally { this.o.onTrip(reason); }','if (finished?.(reply)) this.finish();','if (this.terminalSent || this.pending)'],'match-safety.ts');
  need(read('src/ui/online-match-safety.ts'),['if (closed || safety?.state !== \'active\') return;','onTrip: reason => fail(reasons[reason])','try { safety?.dispose(); } finally { const fn = cleanup; cleanup = undefined; fn?.(); }'],'online-match-safety.ts');
  need(read('src/ui/multiplayer-sprint.ts'),['SprintRoadMarkers','SprintRpcPacer','if (!stopped) timer=setTimeout(()=>void tick(),nextDelay);','// MP-04d2: Sprint 8 never creates or draws road traffic'],'multiplayer-sprint.ts');
  need(read('src/ui/lobby-screen.ts'),['safety!.wrap(online.exchange','safety!.wrap(online.coop','safety!.wrap(online.chase'],'lobby-screen.ts');
  need(read('supabase/gtb_sprint_match_v1.sql'),["raise exception 'Wedstrijd niet actief'","raise exception 'Geen deelnemer'"],'Sprint SQL');
  for(const name of ['gtb_chase_v1','gtb_vault_coop_v1']) need(read('supabase/'+name+'.sql'),["raise exception 'Invalid room'"],name);
  need(read(base+'match-rejection.ts'),['export class MatchRejectedError','export function matchRpcRejection'],'match-rejection.ts');
  read('tests/multiplayer/mp04e1-match-rejection.test.ts');
  const changes=[]; let installed=0;
  for(const [file,plan] of Object.entries(edits)) {
    const path=resolve(root,file), original=readFileSync(path,'utf8'); let next=normalize(original);
    if(plan.every(([,after])=>locate(next,after).length===1)){installed++;continue;}
    if(next.includes('// MP-04e1')) throw Error(`${file}: gedeeltelijke installatie.`);
    for(const [before,after] of plan) next=replaceBlock(next,before,after,file);
    const tmp=path+'.mp04e1.tmp',bak=path+'.mp04e1.bak';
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
  try{const check=process.argv.includes('--check');const n=applyEdits(process.cwd(),check);console.log(`${tag}: ${n} bestaande bestanden ${check?'gereed (niets geschreven)':'gewijzigd'}.`);}
  catch(e){console.error(String(e));process.exitCode=1;}
}
