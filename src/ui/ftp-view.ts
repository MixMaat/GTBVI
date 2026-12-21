// FTP-test in de v1-indeling (GTBVI v1.7.0, FTP-scherm): poster, uitleg, DUUR- en NU-kaart, vermogensgrafiek,
// Start-knop. Alleen weergave: alle waarden komen uit de HUD van de spelmodule. Geen rekenlogica hier.
import { DUUR_S } from '../games/ftp-test/model';
import { drawSprite, spriteLoop } from './sprites';
import './routes.css';
import './ritscherm.css';

export interface FtpView {
  readonly el: HTMLElement;
  plaatsKnoppen(knoppen: readonly HTMLElement[], muziek?: readonly HTMLElement[]): void;
  plaatsBedieningsrij(besturing: HTMLElement): void;
  update(fields: ReadonlyArray<{ readonly key: string; readonly value: unknown }>): void;
  dispose(): void;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

const mmss = (sec: number) => {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export function createFtpView(opts: { ftp: number; onStart: () => void }): FtpView {
  const root = el('div', 'ftp-view');
  const wrap = el('div', 'ftp-wrap');

  const head = el('div', 'ftp-head');
  head.append(el('div', 'ftp-sub', 'ERG-ramp: je vermogen stijgt elke minuut met 20 W. Stop als je het niet meer haalt.'));
  const radio = el('div', 'ftp-radio');
  wrap.append(head, radio);

  const grid = el('div', 'ftp-grid');

  // DUUR-kaart
  const duurKaart = el('div', 'ftp-card');
  duurKaart.append(el('div', 'ftp-lbl', 'DUUR'), el('span', 'ftp-badge', 'ERG-ramp'));
  const timer = el('div', 'ftp-timer', mmss(DUUR_S));
  const balkBuiten = el('div', 'ftpbox');
  const balkBinnen = el('i');
  balkBuiten.append(balkBinnen);
  const verstreken = el('b', undefined, '0:00');
  const verstrekenRij = el('div', 'ftp-kv');
  verstrekenRij.append(el('span', undefined, 'VERSTREKEN'), verstreken);
  const rider = el('canvas');
  rider.width = 120; rider.height = 96;
  rider.style.cssText = 'display:block;height:48px;max-width:100%;object-fit:contain;margin:4px auto';
  function drawRider(): void {
    const g = rider.getContext?.('2d');
    if (!g) return;
    g.clearRect(0, 0, 120, 96);
    drawSprite(g, 'player', 60, 96, 96);
  }
  let stopAnimation: (() => void) | undefined;
  duurKaart.append(timer, balkBuiten, verstrekenRij, rider);

  // NU-kaart
  const nuKaart = el('div', 'ftp-card');
  nuKaart.append(el('div', 'ftp-lbl', 'NU'));
  const groot = el('div', 'ftp-big', '0 W');
  nuKaart.append(groot);
  const waarden: Record<string, HTMLElement> = {};
  for (const [key, label] of [['cad', 'CADANS'], ['pct', '% FTP'], ['avg', 'GEMIDDELD'], ['hr', 'HARTSLAG'], ['spd', 'SNELHEID']] as const) {
    const rij = el('div', 'ftp-kv');
    const w = el('b', undefined, '—');
    rij.append(el('span', undefined, label), w);
    waarden[key] = w;
    nuKaart.append(rij);
  }

  // Vermogensgrafiek (kaart over de volle breedte)
  const grafiekKaart = el('div', 'ftp-card wide');
  grafiekKaart.append(el('div', 'ftp-lbl', 'VERMOGEN-VERLOOP · STERDREMPELS'));
  const chart = el('canvas', 'ftp-chart');
  chart.width = 600; chart.height = 300;
  grafiekKaart.append(chart);

  grid.append(duurKaart, nuKaart, grafiekKaart);
  wrap.append(grid);

  // Start-knop (v1: fstart); Stop/Afbreken staan in de navigatie van de shell
  const voet = el('div', 'ftp-foot');
  const startKnop = el('button', 'p', '▶ Start');
  startKnop.addEventListener('click', () => {
    startKnop.hidden = true;     // na Start verdwijnt de knop; Afbreken staat in de navigatie
    opts.onStart();
  });
  voet.append(startKnop);
  wrap.append(voet);
  root.append(wrap);

  // Data voor de grafiek: één punt per seconde
  let laatsteSeconde = -1;
  const reeksVermogen: number[] = [];
  const reeksDoel: number[] = [];
  let somVermogen = 0;
  let aantalVermogen = 0;

  function tekenGrafiek(): void {
    const g = chart.getContext?.('2d');
    if (!g) return;
    const W = chart.width, H = chart.height, L = 36, R = 8, T = 10, B = 22;
    const maxW = Math.max(400, ...reeksVermogen, ...reeksDoel) * 1.1;
    const X = (i: number) => L + ((W - L - R) * i) / Math.max(1, DUUR_S);
    const Y = (w: number) => T + (H - T - B) * (1 - w / maxW);
    g.clearRect(0, 0, W, H);
    g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(0, 0, W, H);
    // sterdrempels: horizontale lijnen elke 50 W
    g.font = '18px sans-serif'; g.textAlign = 'right';
    for (let w = 0; w <= maxW; w += 50) {
      g.strokeStyle = 'rgba(0,240,255,.25)'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(L, Y(w)); g.lineTo(W - R, Y(w)); g.stroke();
      g.fillStyle = '#00f0ff'; g.fillText(String(w), L - 4, Y(w) + 6);
    }
    // vermogen (gevuld) en doel (stapjes, roze)
    if (reeksVermogen.length > 1) {
      g.beginPath(); g.moveTo(X(0), Y(0));
      reeksVermogen.forEach((w, i) => g.lineTo(X(i), Y(w)));
      g.lineTo(X(reeksVermogen.length - 1), Y(0)); g.closePath();
      g.fillStyle = 'rgba(0,240,255,.2)'; g.fill();
      g.beginPath();
      reeksVermogen.forEach((w, i) => (i ? g.lineTo(X(i), Y(w)) : g.moveTo(X(i), Y(w))));
      g.strokeStyle = '#00f0ff'; g.lineWidth = 3; g.stroke();
    }
    if (reeksDoel.length > 1) {
      g.beginPath();
      reeksDoel.forEach((w, i) => (i ? g.lineTo(X(i), Y(w)) : g.moveTo(X(i), Y(w))));
      g.strokeStyle = '#ff2e97'; g.lineWidth = 2; g.setLineDash([8, 6]); g.stroke(); g.setLineDash([]);
    }
  }

  stopAnimation = spriteLoop(drawRider);
  return {
    el: root,
    plaatsKnoppen(knoppen, muziek = []) { radio.replaceChildren(...knoppen, ...muziek); },
    plaatsBedieningsrij() {},           // geen schakelbediening bij de FTP-test
    update(fields) {
      const get = (k: string) => fields.find((f) => f.key === k)?.value;
      const sec = Number(get('verstreken') ?? 0);
      const rest = Number(get('resterend') ?? DUUR_S);
      const power = Number(get('power') ?? 0);
      const doel = Number(get('doel') ?? 100);
      const cad = Number(get('cadence') ?? 0);
      const hr = get('hr');
      const speed = Number(get('speed') ?? 0);
      timer.textContent = mmss(rest);
      verstreken.textContent = mmss(sec);
      balkBinnen.style.width = `${Math.min(100, (sec / DUUR_S) * 100)}%`;
      groot.textContent = `${Math.round(power)} W`;
      waarden.cad!.textContent = `${Math.round(cad)} rpm`;
      waarden.pct!.textContent = `${Math.round((power / opts.ftp) * 100)} %`;
      somVermogen += power; aantalVermogen++;
      waarden.avg!.textContent = `${Math.round(somVermogen / aantalVermogen)} W`;
      waarden.hr!.textContent = hr === null || hr === undefined ? '—' : `${Math.round(Number(hr))} bpm`;
      waarden.spd!.textContent = `${speed.toFixed(1)} km/u`;
      // grafiek: één punt per seconde
      if (sec !== laatsteSeconde && sec >= 0) {
        laatsteSeconde = sec;
        reeksVermogen.push(power);
        reeksDoel.push(doel);
        tekenGrafiek();
      }
    },
    dispose() { stopAnimation?.(); },
  };
}
