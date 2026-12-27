import { renderFrame, CHASE_VIEW } from './render-context';
import { nieuweStatus } from '../games/vluchten/model';
import { tekenVluchten } from '../games/vluchten/render';
import { newTraffic, stepTraffic } from '../games/vluchten/traffic';
import './ftp-survival.css';

export interface FtpView {
  readonly el: HTMLElement;
  plaatsKnoppen(knoppen: readonly HTMLElement[], muziek?: readonly HTMLElement[]): void;
  plaatsBedieningsrij(besturing: HTMLElement): void;
  update(fields: ReadonlyArray<{ readonly key: string; readonly value: unknown }>): void;
  dispose(): void;
}
function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e;
}
const mmss = (s: number) => `${Math.floor(s/60)}:${String(Math.floor(s%60)).padStart(2,'0')}`;
export function createFtpView(): FtpView {
  const root = el('div','ftp-view most-wanted');
  const nav = el('div','ftp-radio');
  const title = el('h2','mw-title','MOST WANTED – FTP SURVIVAL');
  const info = el('div','ftp-sub','5 minuten warming-up. Daarna 100 W, elke minuut met 20 W omhoog. Stop bij je fysieke grens; fiets daarna rustig uit.');
  const phaseLabel = el('div','mw-phase','WARMING-UP');
  const grid = el('div','mw-hud');
  const values: Record<string,HTMLElement> = {};
  for (const [key,label] of [['time','TIJD'],['resterend','FASETIJD'],['power','VERMOGEN'],['doel','DOELVERMOGEN'],['cadence','CADANS'],['hr','HARTSLAG'],['speed','SNELHEID'],['estimate','VOORLOPIGE FTP']]) {
    const tile = el('div','mw-tile'); const value = el('b',key === 'resterend' ? 'ftp-timer' : '',key === 'resterend' ? '5:00' : '—'); values[key!] = value; tile.append(el('span','',label),value); grid.append(tile);
  }
  const scene = el('div','mw-scene'); const canvas = el('canvas'); canvas.width=CHASE_VIEW.width; canvas.height=CHASE_VIEW.height; canvas.setAttribute('aria-label','Most Wanted politieachtervolging'); scene.append(canvas);
  info.hidden = true;
  root.append(title,nav,info,phaseLabel,grid,scene);
  const status = nieuweStatus();
  const traffic = newTraffic();
  function draw() { renderFrame(canvas.getContext?.('2d') ?? null,rc=>tekenVluchten(rc,status,false,traffic.cars,0,true),CHASE_VIEW); }
  draw();
  return { el:root, plaatsKnoppen(knoppen,muziek=[]) {nav.replaceChildren(...knoppen,...muziek);}, plaatsBedieningsrij() {},
    update(fields) {
      const get = (k:string) => fields.find(f=>f.key===k)?.value;
      const phase = String(get('phase') ?? 'warm');
      phaseLabel.textContent = ({warm:'WARMING-UP',ramp:'ACHTERVOLGING',busted:'BUSTED! – TEST AFGEROND',cool:'COOLING-DOWN'} as Record<string,string>)[phase] ?? phase;
      for (const key of Object.keys(values)) { const v=get(key); values[key]!.textContent = v == null ? '—' : key==='resterend' ? mmss(Number(v)) : key==='_stars' ? `${v}/6` : `${typeof v==='number' ? new Intl.NumberFormat('nl-NL',{maximumFractionDigits:key==='speed'?1:0,useGrouping:false}).format(v) : v}${['power','doel','estimate'].includes(key)?' W':key==='cadence'?' rpm':key==='hr'?' bpm':key==='speed'?' km/u':''}`; }
      const elapsed = Number(get('_visualElapsed') ?? 0);
      const distance = Number(get('_visualDistance') ?? 0);
      stepTraffic(traffic, Math.max(0, elapsed-status.elapsed), Math.max(0, distance-status.distanceM)*5);
      status.elapsed=elapsed; status.distanceM=distance; status.stars=Number(get('_stars')??0); status.gapM=45; status.policeNear=.7;
      status.fase=phase==='ramp'?'achtervolging':phase==='busted'?'gepakt':'op-de-vlucht';
      canvas.style.filter=phase==='busted'?'grayscale(1)':''; draw();
    }, dispose() {} };
}
