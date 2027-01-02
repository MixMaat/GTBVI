// Guarded integration into the existing shared vault UI. Only co-op behaviour changes.
import { readFileSync, writeFileSync, renameSync, unlinkSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const file = 'src/ui/multiplayer-vault.ts';
const edits = [
  ["import type { MatchSample } from '../services/multiplayer/sprint-match';", `import type { MatchSample } from '../services/multiplayer/sprint-match';
import { advanceCoopHost, freshCoopPair, CoopStopWindow } from '../services/multiplayer/coop-progress'; // MP-07
import { MatchRejectedError } from '../services/multiplayer/match-rejection';`],
  ['const fixer=new DynamicDialogue();', 'const coopStop = new CoopStopWindow(); let coopFinal = false, lastRoundTrip = Infinity;\n  const fixer=new DynamicDialogue();'],
  ["end.onclick=()=>{stop=true;lease.release();};", `const requestStop = () => {
    stop = true;
    if (!versus) {
      coopStop.request(performance.now());
      end.disabled = true;
      select.querySelectorAll('button').forEach(b => b.disabled = true);
      status.textContent = 'Samen stoppen…';
    }
    if (lease.active) lease.release();
  };
  end.onclick=requestStop;`],
  ['const loop=async()=>{if(dead)return;const now=performance.now(),dt=Math.min(1,(now-last)/1000);last=now;const s=sample();if(!lease.active)stop=true;else lease.touch();', `const finishUnconfirmed = () => {
    if (dead) return;
    coopFinal = true; dead = true; stop = true;
    if (lease.active) lease.release();
    cancelAnimationFrame(raf); clearTimeout(timer);
    document.removeEventListener('visibilitychange', hidden);
    sound?.dispose(); end.disabled = true; select.hidden = true;
    text.textContent = 'CO-OP · AFGEBROKEN';
    status.textContent = 'Wedstrijd beëindigd · geen bevestigd gezamenlijk eindresultaat.';
    dialog.textContent = 'Kies TERUG voor een nieuwe wedstrijd.';
  };
  const loop=async()=>{if(dead)return;
    const now=performance.now(), elapsed=Math.max(0,(now-last)/1000), dt=Math.min(1,elapsed);last=now;
    const s=sample();
    if(!lease.active){if(versus)stop=true;else if(!stop)requestStop();}else lease.touch();
    if(dead)return;
    if(!versus && stop && coopStop.expired(now)){finishUnconfirmed();return;}`],
  ['const fresh=!!(a&&b&&reply&&Date.now()-lastReceived<2000&&reply.now-a.at<2000&&reply.now-b.at<2000&&a.power!==null&&(versus?b.power!==null:b.cadence!==null));', `const ownValue = isPower ? s?.power : s?.cadence;
    const pair = !versus && typeof ownValue === 'number' && Number.isFinite(ownValue) && ownValue >= 0
      ? freshCoopPair(reply,power.id,cadence.id,Math.max(0,now-lastReceived)+lastRoundTrip) : null;
    const fresh=versus ? !!(a&&b&&reply&&Date.now()-lastReceived<2000&&reply.now-a.at<2000&&reply.now-b.at<2000&&a.power!==null&&b.power!==null) : pair!==null;
    if(!versus && !stop && (a?.stop || b?.stop)) requestStop();`],
  ['if(now-lastHealthy>=10000){stop=true;if(lease.active)lease.release();}', 'if(now-lastHealthy>=10000){if(versus){stop=true;if(lease.active)lease.release();}else if(!stop)requestStop();}'],
  ["if(host){if(stop||a?.stop||b?.stop){model.stop();duel.stop();}else if(fresh&&a&&b){if(versus){duel.tick(dt,[a.power!,b.power!]);}else{if(model.phase==='recovery')model.select(agreedChoice(a.choice,b.choice,model.difficulty));model.tick(dt,a.power,b.cadence);}}else if(!versus)model.tick(dt,null,null);state=snapshot(!fresh);}", `if(host){
      if(stop||a?.stop||b?.stop){model.stop();duel.stop();}
      else if(versus){if(fresh&&a&&b)duel.tick(dt,[a.power!,b.power!]);}
      else advanceCoopHost(model,elapsed,pair);
      state=snapshot(versus&&!fresh);
    }`],
  ["reply=await exchange(room.code,room.startsAt!,{power:stop?null:s?.power??null,cadence:stop?null:s?.cadence??null,choice,stop},host?state:null);lastReceived=Date.now();if(dead)return;", `const sentAt = performance.now();
    reply=await exchange(room.code,room.startsAt!,{power:stop?null:s?.power??null,cadence:stop?null:s?.cadence??null,choice:!versus&&stop?null:choice,stop},host?state:null);
    const receivedAt = performance.now(); lastRoundTrip=receivedAt-sentAt; lastReceived=versus?Date.now():receivedAt;
    if(dead)return;
    if(!versus && reply.state?.phase!=='finished' && !stop && (reply.players[power.id]?.stop || reply.players[cadence.id]?.stop)) requestStop();`],
  ["if(stop&&!host&&performance.now()-lastHealthy>=10000)", "if(versus&&stop&&!host&&performance.now()-lastHealthy>=10000)"],
  ['state=reply.state;const v=state;if(v){', `state=reply.state;const v=state;
    const waiting = !versus && !freshCoopPair(reply,power.id,cadence.id,lastRoundTrip);
    if(!versus&&!v)status.textContent=stop?'Samen stoppen…':'Wachten op de gezamenlijke kluisstatus…';
    if(v){`],
  ["if(v.paused||!valid)", "if((versus?v.paused:waiting)||!valid)"],
  ["if(v.phase==='finished'){cancelAnimationFrame(raf);", `if(v.phase==='finished'){
      if(!versus){coopFinal=true;dead=true;document.removeEventListener('visibilitychange',hidden);select.hidden=true;}
      cancelAnimationFrame(raf);`],
  ["}catch(e){dialog.textContent='📢 FIXER: Verbinding onderbroken.';", `}catch(e){
    if(dead)return;
    if(!versus && e instanceof MatchRejectedError){finishUnconfirmed();return;}
    if(!versus && stop){
      reply=null;
      if(coopStop.expired(performance.now())){finishUnconfirmed();return;}
      status.textContent='Samen stoppen · wachten op bevestiging…';
    }else{
    dialog.textContent='📢 FIXER: Verbinding onderbroken.';`],
  ["cancelAnimationFrame(raf);return;}}if(!dead)timer=setTimeout(()=>void loop(),250);", `cancelAnimationFrame(raf);if(!versus)finishUnconfirmed();return;}}}
    if(!versus && stop){if(coopStop.expired(performance.now())){finishUnconfirmed();return;}status.textContent='Samen stoppen · wachten op bevestiging…';}
    if(!dead)timer=setTimeout(()=>void loop(),250);`],
  ["if(document.hidden){stop=true;lease.release();}", "if(document.hidden&&!dead)requestStop();"],
  ["void exchange(room.code,room.startsAt!,{power:null,cadence:null,choice:null,stop:true},null).catch(()=>{});", "if(versus||!coopFinal)void exchange(room.code,room.startsAt!,{power:null,cadence:null,choice:null,stop:true},null).catch(()=>{});"],
];
const oldLabel = "v.paused?' · GEPAUZEERD':''";
const newLabel = "versus?(v.paused?' · GEPAUZEERD':''):(waiting?' · MEETGEGEVENS ONTBREKEN':'')";
const normalize = s => s.replace(/\r\n/g,'\n');
const count = (s,p) => s.split(p).length-1;
function need(s, anchors, name){for(const a of anchors)if(!s.includes(a))throw Error(`${name}: voorwaarde ontbreekt: ${a}`);}
export function transform(source){
  let s=normalize(source);
  if(s.includes('// MP-07')){
    // Guard against accidental re-application to a partially changed file.
    if(!edits.every(([,after])=>count(s,after)===1) || count(s,newLabel)!==3)throw Error('MP-07: gedeeltelijke/gewijzigde installatie.');
    return s;
  }
  for(const [a,b] of edits){if(count(s,a)!==1)throw Error(`${file}: bronanker ontbreekt/niet uniek: ${a.slice(0,100)}`);s=s.replace(a,()=>b);}
  if(count(s,oldLabel)!==3)throw Error(`${file}: onverwachte statuslabels.`);
  s=s.replaceAll(oldLabel,()=>newLabel);
  return s;
}
export function apply(root,check=false){
  const read=f=>normalize(readFileSync(resolve(root,f),'utf8'));
  if(JSON.parse(read('package.json')).version!=='2.0.1')throw Error('Onverwachte packageversie.');
  need(read('src/services/multiplayer/match-safety.ts'),['rejectServerMatch(): void','MATCH_REPLY_LIMIT_MS = 3000','MATCH_PEER_LIMIT_MS = 5000','if (this.terminalSent || this.pending)'],'MP-04e1');
  need(read('src/ui/lobby-screen.ts'),['safety!.wrap(online.coop','assertPrepared','checkMultiplayerDownloads'],'MP-05 lobby');
  // MP-05 on the installed main uses rider-choice.ts as its sole catalog.
  need(read('src/ui/rider-choice.ts'),['const riderRegistry','export const riderIds','export const riderSheets','export function riderSheet','Object.hasOwn(riderRegistry, value)'],'MP-05 rider registration');
  need(read('src/services/multiplayer/rider-id.ts'),['export function validRiderId','export function normalizeRiderId','MAX_RIDER_ID_LENGTH = 48'],'MP-05 rider ID validation');
  need(read('src/services/multiplayer/lobby.ts'),['rider: normalizeRiderId(cmd.rider)'],'MP-05 lobby rider validation');
  need(read('src/ui/sprites.ts'),['...riderSheets'],'MP-05 sprite registry');
  need(read('src/ui/multiplayer-download-check.ts'),['sprintRivalRiderId','riderSheet'],'MP-05 rider downloads');
  need(read('src/services/multiplayer/coop-progress.ts'),['export function advanceCoopHost','export function freshCoopPair','export class CoopStopWindow'],'MP-07 helper');
  need(read('src/games/vault/combination-model.ts'),['super.tick(seconds,null);return;','override advance(seconds:number)'],'kluis combinatie');
  need(read('src/games/vault/power-model.ts'),['this.samples=[];this.high=this.low=0;return;'],'kluis vermogen');
  need(read('src/games/vault/preview-model.ts'),["stop(): void",'advance(seconds: number): void'],'kluis klok');
  const path=resolve(root,file), original=readFileSync(path,'utf8'), next=transform(original);
  if(normalize(original)===next)return 0;
  if(check)return 1;
  const tmp=path+'.mp07.tmp';
  if(existsSync(tmp))throw Error('Tijdelijk MP-07-bestand bestaat al.');
  try{writeFileSync(tmp,original.includes('\r\n')?next.replace(/\n/g,'\r\n'):next,{flag:'wx',encoding:'utf8'});if(readFileSync(path,'utf8')!==original)throw Error('Bron tussentijds gewijzigd.');renameSync(tmp,path);}
  catch(e){if(existsSync(tmp))unlinkSync(tmp);throw e;}
  return 1;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{const check=process.argv.includes('--check');const n=apply(process.cwd(),check);console.log(`MP-07: ${n} bestaande bestanden ${check?'gereed (niets geschreven)':'gewijzigd'}.`);}
  catch(e){console.error(String(e));process.exitCode=1;}
}

