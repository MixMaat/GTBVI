import type { Screen } from '../core/router';
import { VaultPreviewModel, doorFrame, vaultDifficulties, vaultSeconds, type VaultDifficulty } from '../games/vault/preview-model';
import { advanceCycle } from './animation-clock';
import './vault-preview.css';
const riderUrl = new URL('../assets/sprites/cyclist-player-pedals.webp', import.meta.url).href;
const root = `${import.meta.env.BASE_URL}assets/vault/`;
const door = (n: number) => `door-frames/vault-door-${String(n).padStart(2, '0')}.webp`;
const room = (n: number) => `vault-room-0${n}.webp`;
const files = [...Array.from({length:17}, (_,i)=>door(i)), ...[1,2,3].map(room), ...['frame','opening','interior-full','interior-empty','lock-wheel','bike-trainer-base','bike-trainer-roller-01','alarm-red','alarm-blue','money-bundle','gold-bar','money-bag','corridor','selection-room'].map(n=>`vault-${n}.webp`)];
export function vaultPreviewScreen(back: () => void): Screen<void> & { dispose(): void } {
  let dispose = () => {};
  return { id: 'vault-preview', mount() {
    const m = new VaultPreviewModel();
    const page = document.createElement('section'); page.className = 'screen vault-preview';
    const make = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '') => { const e = document.createElement(tag); e.textContent = text; return e; };
    const title = make('h2','OPEN DE KLUIS · GRAFISCHE TEST');
    const info = make('p','Alleen demonstratie: geen trainerbesturing, echte inkomsten of ritopslag.');
    const hud = make('p'); hud.className = 'vault-preview-hud';
    const canvas = make('canvas'); canvas.width = 1920; canvas.height = 1080; canvas.setAttribute('aria-label','Grafische kluisdemonstratie');
    const controls = make('div'); controls.className = 'vault-preview-controls';
    const button = (text: string, fn: () => void) => { const b = make('button',text); b.type='button'; b.onclick=fn; controls.append(b); return b; };
    const range = (name: string, max: number, value: number) => { const label = make('label',name); const input = make('input'); input.type='range'; input.min='0'; input.max=String(max); input.value=String(value); label.append(input); controls.append(label); return input; };
    const opening = range('Deur',100,0), cadence = range('Cadans (rpm)',130,85), alarm = range('Alarmen',3,0), loot = range('Buit (demo)',100,0);
    const choice = make('div'); choice.className='vault-preview-choices';
    const choices = vaultDifficulties.map((name,i)=>{ const b=make('button',`${name} · ${vaultSeconds[i]} s`); b.onclick=()=>m.select(i as VaultDifficulty); choice.append(b); return b; });
    const skip = button('Fase overslaan',()=>m.advance(m.remaining));
    const close = button('Kluis sluiten',()=>m.close());
    const stop = button('Stoppen',()=>m.stop());
    button('Terug',back);
    page.append(title,info,hud,canvas,choice,controls);
    const images = new Map<string,HTMLImageElement>();
    for (const f of [...files,'rider']) { const im = new Image(); im.src=f==='rider'?riderUrl:root+f; images.set(f,im); }
    const g = canvas.getContext('2d');
    let last = performance.now(), phase=0, handle=0, dead=false, previousRound=1;
    const draw = (now: number) => {
      if(dead) return;
      const dt=Math.max(0,Math.min(250,now-last)); last=now; m.advance(dt/1000);
      if(previousRound!==m.round){ opening.value='0'; alarm.value='0'; loot.value='0'; previousRound=m.round; }
      if(m.phase==='vault'){ m.opening=Number(opening.value); m.alarms=Number(alarm.value); }
      const missing = [...images.values()].filter(im=>im.complete&&!im.naturalWidth).length;
      info.textContent = missing ? `Grafische test: ${missing} asset(s) konden niet worden geladen.` : 'Alleen demonstratie: geen trainerbesturing, echte inkomsten of ritopslag.';
      const labels={intro:'GTBVI',warmup:'WARMING-UP',vault:'KLUIS KRAKEN',recovery:'COOLING-DOWN · KIES VOLGENDE KLUIS',transition:'VOLGENDE KLUIS',finished:'DEMO AFGEROND'};
      hud.textContent=`${labels[m.phase]} · Kluis ${m.round} · ${Math.ceil(m.remaining)} s · ${vaultDifficulties[m.difficulty]} · Alarm ${m.alarms}/3`;
      choices.forEach((b,i)=>{b.disabled=m.phase!=='recovery'&&m.phase!=='intro'; b.setAttribute('aria-pressed',String(i===m.next));});
      opening.disabled=alarm.disabled=loot.disabled=close.disabled=m.phase!=='vault'; skip.disabled=stop.disabled=m.phase==='finished';
      phase=advanceCycle(phase,Number(cadence.value),dt);
      if(g){
        const img=(f:string,x:number,y:number,w:number,h:number)=>{const im=images.get(f);if(im?.complete&&im.naturalWidth)g.drawImage(im,x,y,w,h);};
        g.fillStyle='#101529';g.fillRect(0,0,1920,1080);
        if(m.phase==='recovery') img('vault-selection-room.webp',0,0,1920,1080);
        else if(m.phase==='transition') { img('vault-corridor.webp',0,0,1920,1080); const x=1920*m.remaining/3; img(room(m.next%3+1),x,0,1920,1080); }
        else {
          img(room(m.difficulty%3+1),0,0,1920,1080);
          g.save();g.translate(749,138);g.scale(.929,.929);
          img(Number(loot.value)>80?'vault-interior-empty.webp':'vault-interior-full.webp',169,134,544,544);
          img('vault-frame.webp',0,0,960,800);img('vault-opening.webp',0,0,960,800);
          const f=doorFrame(m.opening);img(door(f),0,0,960,800);
          const c=Math.cos(f*Math.PI/32);if(c>.01)img('vault-lock-wheel.webp',853-412*c-145*c,261,290*c,290);
          g.restore();
          // Wheel centres measured approximately from the actual 384px pedal cell (82,301), (302,301).
          const scale=1.48, rx=110, ry=285, rear=rx+82*scale, front=rx+302*scale, axle=ry+301*scale;
          const k=(front-rear)/702, bx=rear-159*k, by=axle+87*scale-57*k;
          img('vault-bike-trainer-base.webp',bx,by,1040*k,137*k);
          for(const pos of [67,251,953]){g.save();g.translate(bx+pos*k,by+57*k);g.rotate(-phase*Math.PI*2);img('vault-bike-trainer-roller-01.webp',-52*k,-52*k,104*k,104*k);g.restore();}
          const rider=images.get('rider'), frame=Math.floor(phase*8);if(rider?.complete&&rider.naturalWidth)g.drawImage(rider,frame%4*384,Math.floor(frame/4)*384,384,384,rx,ry,384*scale,384*scale);
          if(m.alarms>0){g.globalAlpha=.35+.35*Math.abs(Math.sin(now/180));img('vault-alarm-red.webp',0,0,420,650);img('vault-alarm-blue.webp',1500,0,420,650);g.globalAlpha=1;}
          for(let i=0;i<Math.ceil(Number(loot.value)/20);i++)img('vault-money-bundle.webp',1100+i*100,930-(i%2)*30,150,61);
        }
        if(m.phase==='intro'||m.phase==='finished'){g.fillStyle='#101529bb';g.fillRect(0,0,1920,1080);g.fillStyle='#fff';g.font='bold 80px sans-serif';g.textAlign='center';g.fillText(labels[m.phase],960,540);}
      }
      handle=requestAnimationFrame(draw);
    };
    handle=requestAnimationFrame(draw);
    dispose=()=>{dead=true;cancelAnimationFrame(handle);};
    return page;
  }, onLeave(){dispose();}, dispose(){dispose();} };
}
