import { speedText } from './sprint8-speed';
// Sprint 8 in de v1-indeling (GTBVI v1.7.0): startscherm (logo, welkomstekst, moeilijkheid, modus, START) en
// het schermvullende racescherm (scène, HUD-tegels rechts, faselabel links, niveauknoppen, tijdlijn onderaan,
// verhaalregels). Alleen weergave: alle waarden komen uit de HUD van de spelmodule.
import { S8_WELKOM_DELEN, S8_NAMEN } from '../games/sprint8/data';
import { dialogueEmoji } from './dialogue-profiles';
import { schaalVoor, S8_TOT, type Diff } from '../games/sprint8/model';
import { dollars } from '../games/sprint8/geld';
import { drawScenery } from './scenery';
import { createOncomingTraffic, roadTrafficAllowed } from './oncoming-traffic';
import { sceneryPreference, sceneryTravelOffset } from './scenery-627';
import type { RiderId } from './rider-choice';
import { drawSprite, spriteLoop, type SpriteId } from './sprites';
import './routes.css';
import './ritscherm.css';

import { sprintOpponent } from '../games/sprint8/rivals';
import { warmIntro, rivalDepth } from './sprint8-intro';
export { SPRINT_RIDERS, sprintOpponent } from '../games/sprint8/rivals';
export interface Sprint8View {
  readonly el: HTMLElement;
  plaatsKnoppen(knoppen: readonly HTMLElement[], muziek?: readonly HTMLElement[]): void;
  plaatsBedieningsrij(besturing: HTMLElement): void;
  update(fields: ReadonlyArray<{ readonly key: string; readonly value: unknown }>): void;
  dispose(): void;
}

// v1-constanten (S8F, S8H, S8SK, S8RID, S8OC) en kleuren (S8_KLEUR), zelfde waarden als de bron.
const S8F = ['😀', '😃', '😄', '😁', '😆', '😊', '🤩', '😎', '🥳', '😉', '😇', '🤗'];
const S8H = ['🙌', '👏', '🙋'];
const S8SK = ['', '🏻', '🏼', '🏽', '🏾', '🏿'];
const S8RID = ['🚴🏾', '🚴🏻', '🚴🏿', '🚴🏼'];
const S8OC = ['#ff8a3d', '#ffe066', '#c58bff', '#5dff7a', '#2ee6d6', '#ff4d4d'];
const S8_KLEUR: Record<string, string> = { rico: '#ff2e97', maya: '#c58bff', dante: '#ff8a3d', jax: '#5dff7a', speler: '#00f0ff' };

/** Midden van de lijn volgt dezelfde canvaspositie als de fietser. */
export function sprintLijnX(sx: number, rest: number): number {
  return sx - (sx + 40) * rest / 5;
}
// The left-facing player sheet has its front tyre at x=379 of 384 before mirroring.
export function sprintRiderHeight(scale: number): number { return 1.5 * Math.max(100, 100 * scale); }
export function sprintVoorwielX(sx: number, scale: number): number {
  return sx - sprintRiderHeight(scale) * (379 / 384 - 0.5);
}
export function sprintAftelling(rest: number): string {
  return rest <= 0 ? 'START!' : String(Math.ceil(rest));
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

/** Segmenten van de tijdlijn: warming-up, 8 sprints met herstel ertussen, cooling-down (v1 s8bar). */
const SEGMENTEN: { k: 'w' | 's' | 'r' | 'c'; lengte: number }[] = [
  { k: 'w', lengte: 150 },
  ...Array.from({ length: 8 }, (_, i) => [
    { k: 's' as const, lengte: 30 },
    ...(i < 7 ? [{ k: 'r' as const, lengte: 90 }] : []),
  ]).flat(),
  { k: 'c', lengte: 150 },
];

export function createSprint8View(opts: {
  rules?: () => HTMLElement;
  ftp: number;
  rider?: RiderId;
  onStart: (diff: Diff, mode: 'erg' | 'sim', schaal: number, breedte: number) => boolean | void;
  onGewonnen?: () => void;
}): Sprint8View {
  let diff: Diff = 'normaal';
  let mode: 'erg' | 'sim' = 'sim';
  let gestart = false;
  let schaal = 1;

  const root = el('div', 'sprint8-view');
  root.dataset.start = '1';   // zolang het startscherm zichtbaar is: de navigatie toont geen Afbreken (CSS)

  // ---- Startscherm (v1 #s8) ----
  const startPaneel = el('div', 's8-start');
  const logo = el('img', 's8-logo'); logo.src = new URL('../assets/wantedride/sprint8.jpg', import.meta.url).href; logo.alt = 'Sprint 8';
  let welkomIndex = 0;
  const welkomTekst = (i: number) => {
    const env = sceneryPreference('sprint8');
    const location = env === 'colosseum' ? 'in het Colosseum' : env === 'roubaix' ? 'op de wielerbaan van Roubaix' : env === 'italy' ? 'in Italië' : env === 'france' ? 'in Frankrijk' : env === 'philips-stadion' ? 'in het Philips Stadion in Eindhoven' : env === 'az-stadion' ? 'in het AZ Stadion in Alkmaar' : env === 'eindhoven' ? 'in Eindhoven' : env === 'alkmaar' ? 'in Alkmaar' : env === 'holland' ? 'in Holland' : env === 'ocean-drive' ? 'op Ocean Drive' : env === 'suburbia' ? 'in Suburbia' : 'in Vice City';
    return S8_WELKOM_DELEN[i]!.replace('in Vice City', location);
  };
  const welkom = el('div', 's8-kaart', `${dialogueEmoji('Verteller')} ${welkomTekst(0)}`);
  welkom.style.minHeight = '6em';
  const welkomTimer = window.setInterval(() => { welkomIndex = (welkomIndex + 1) % S8_WELKOM_DELEN.length; welkom.textContent = `${dialogueEmoji('Verteller')} ${welkomTekst(welkomIndex)}`; }, 10000);
  startPaneel.append(logo, el('div', 's8-sub', 'ACHT RONDES. ÉÉN KAMPIOEN.'), welkom);
  const ftpRegel = el('div', 's8-info', '');
  const infoRegel = el('div', 's8-info', '8 sprints van 30 s · 90 s herstel · 2,5 min warming-up · 2,5 min cooling-down');
  startPaneel.append(ftpRegel, infoRegel);
  const diffRij = el('div', 's8-keuze');
  diffRij.append(el('div', 's8-lbl', 'MOEILIJKHEID'));
  const diffKnoppen: HTMLButtonElement[] = [];
  for (const [v, t] of [['rustig', 'RUSTIG'], ['normaal', 'NORMAAL'], ['uitdagend', 'UITDAGEND']] as const) {
    const b = el('button', 's8-kies', t); b.dataset.k = v;
    b.addEventListener('click', () => { diff = v; markeer(); });
    diffKnoppen.push(b); diffRij.append(b);
  }
  const modusRij = el('div', 's8-keuze');
  modusRij.append(el('div', 's8-lbl', 'MODUS'));
  const modusKnoppen: HTMLButtonElement[] = [];
  for (const [v, t] of [['sim', 'SIM'], ['erg', 'ERG']] as const) {
    const b = el('button', 's8-kies', t); b.dataset.k = v;
    b.addEventListener('click', () => { mode = v; markeer(); });
    modusKnoppen.push(b); modusRij.append(b);
  }
  function markeer(): void {
    diffKnoppen.forEach((b) => b.classList.toggle('sel', b.dataset.k === diff));
    modusKnoppen.forEach((b) => b.classList.toggle('sel', b.dataset.k === mode));
    ftpRegel.textContent = `FTP ${opts.ftp} W · ${diff.toUpperCase()} · ${mode.toUpperCase()}`;
  }
  const startKnop = el('button', 's8-start-knop', '▶ START');
  startKnop.addEventListener('click', () => {
    if (gestart) return;
    // Laat de app eerst controleren of de trainer beschikbaar is. Bij weigering
    // blijft het startscherm zichtbaar in plaats van een leeg zwart racescherm.
    schaal = schaalVoor(window.innerWidth, window.innerHeight);
    const akkoord = opts.onStart(diff, mode, schaal, 1280);
    if (akkoord === false) return;
    gestart = true;
    window.clearInterval(welkomTimer);
    root.dataset.start = '0';
    startPaneel.hidden = true;
    race.hidden = false;
    // Teken direct bij de klik; de eerste spelupdate volgt pas na de countdown.
    tekenScene();
  });
  startPaneel.append(diffRij, modusRij); if(opts.rules) startPaneel.append(opts.rules()); startPaneel.append(startKnop);
  markeer();
  root.append(startPaneel);

  // ---- Racescherm: schermvullend, zoals v1 ----
  const race = el('div', 's8-race');
  race.hidden = true;
  const canvas = el('canvas', 's8-scene');
  // Vaste interne resolutie voorkomt een 0x0-canvas wanneer het racescherm
  // tijdens de overgang van countdown naar running nog geen layoutmaat heeft.
  canvas.width = 1280;
  canvas.height = 720;
  // linksboven: fase (v1 #stars en #wlabel)
  const linksBlok = el('div', 's8-links');
  const ronde = el('div', 's8-fase-groot', 'WARMING-UP');
  const faseKlein = el('div', 's8-fase-klein', '');
  linksBlok.append(ronde, faseKlein);
  // rechts: vijf tegels (v1: SCORE, FASE, VERMOGEN, DOEL % FTP · FTP, CADANS)
  const tegels = el('div', 's8-tegels');
  const tegel = (lbl: string) => { const t = el('div', 's8-tegel'); t.append(el('span', undefined, lbl)); const w = el('b', undefined, '—'); t.append(w); tegels.append(t); return { t, w }; };
  const scoreW = tegel('GELD · JIJ / TEGENSTANDER');
  const eigenGeld = el('strong', 's8-eigen-geld');
  const tegenGeld = el('strong', 's8-tegen-geld');
  scoreW.w.replaceChildren(eigenGeld, document.createTextNode(' / '), tegenGeld);
  const faseW = tegel('FASE');
  const vermW = tegel('VERMOGEN');
  const pctW = tegel('DOEL % FTP · FTP');
  const cadW = tegel('CADANS');
  const speedW = tegel('SNELHEID');
  speedW.t.classList.add('s8-speed');
  scoreW.w.classList.add('s8-score');
  // midden: boodschap (v1 #msg)
  const boodschap = el('div', 's8-msg', '');
  const subRegel = el('div', 's8-subregel', '');
  // onder: verhaal, niveau- en versnellingsknoppen, tijdlijn
  const verhaal = el('div', 's8-verhaal');
  const bedBalk = el('div', 's8-bed');
  const gearTekst = el('span', 's8-gear', 'G 12');
  gearTekst.dataset.groep = 'versnelling';
  const niveauTekst = el('div', 's8-niveau', '0 stap (0% FTP)');
  const tijdlijn = el('div', 's8-tijdlijn');
  const markering = el('div', 's8-mark');
  SEGMENTEN.forEach((s) => {
    const d = el('div', `s8seg s8-${s.k}`);
    d.style.flex = String(s.lengte);
    tijdlijn.append(d);
  });
  tijdlijn.append(markering);
  const uitslagPaneel = el('div', 's8-uitbetaling');
  uitslagPaneel.hidden = true;
  const uitslagTitel = el('div', 's8-uitbetaling-titel');
  const uitslagGeld = el('div', 's8-uitbetaling-geld');
  const uitslagInfo = el('div', 's8-uitbetaling-info');
  const biljetten = el('div', 's8-biljetten');
  biljetten.setAttribute('aria-hidden', 'true');
  uitslagPaneel.append(uitslagTitel, uitslagGeld, uitslagInfo, biljetten);
  tegels.append(uitslagPaneel);
  race.append(canvas, linksBlok, tegels, boodschap, subRegel, verhaal, niveauTekst, bedBalk, tijdlijn);
  const radio = el('div', 's8-radio'); race.append(radio);
  root.append(race);

  // ---- toestand ----
  let laatsteRonde = 0;
  let regelNr = 0, gewonnenNr = 0;      // het spel telt regels vanaf 0 (0 = nog geen regel)
  const regels: { k: string; tekst: string }[] = [];
  const t0 = performance.now();
  let laatsteVelden: Map<string, unknown> = new Map();
  const traffic = createOncomingTraffic();

  function tekenScene(): void {
    const g = canvas.getContext?.('2d');
    if (!g) return;
    const w = canvas.width, h = canvas.height;
    const f = (k: string) => Number(laatsteVelden.get(k) ?? 0);
    const fase = String(laatsteVelden.get('_fase') ?? 'warm');
    const D = f('_D'), sx = f('_sx'), ox = f('_ox');
    const oppOn = f('_oppOn') === 1, flash = f('_flash'), alarm = f('_alarm');
    const sprint = Number(laatsteVelden.get('ronde') ?? 0);
    const s = schaal;
    const sec = (performance.now() - t0) / 1000;
    const ty = h * 0.43, th = h * 0.34, yw = ty + th * 0.82;
    const fs = Math.max(54, Math.min(w / 13, 70 * s));
    const bounce = fase === 'sprint' ? fs * 0.25 : fs * 0.05;
    g.clearRect(0, 0, w, h);
    if (!drawScenery(g,w,h,ty,ty+th,sceneryTravelOffset('sprint8',D),true,sceneryPreference('sprint8'))) {
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#0a0016'); bg.addColorStop(0.5, '#2a0a3a'); bg.addColorStop(1, '#120020');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    // publiek
    const sp = fs * 1.05, N = Math.ceil(w / sp) + 2, total = N * sp;
    g.font = `${fs}px serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 0; i < N; i++) {
      const x = (((i * sp + D) % total) + total) % total - sp;
      const base = (i * 7) % (S8F.length + S8H.length);
      const e = base < S8F.length ? S8F[base]! : S8H[base - S8F.length]! + S8SK[(i * 5) % S8SK.length];
      g.fillText(e, x, ty - fs * 0.8 + Math.sin(sec * (fase === 'sprint' ? 5 : 2.5) + i * 0.8) * bounce);
    }
    // baan
    g.fillStyle = '#1a0b26'; g.fillRect(0, ty, w, th);
    g.strokeStyle = '#00f0ff'; g.lineWidth = 2; g.shadowColor = '#00f0ff'; g.shadowBlur = 10;
    g.beginPath(); g.moveTo(0, ty); g.lineTo(w, ty); g.stroke(); g.shadowBlur = 0;
    const P = 70 * s, off = ((D % P) + P) % P;
    g.fillStyle = 'rgba(255,255,255,.55)';
    for (let k = 1; k < 3; k++) { const yy = ty + (th * k) / 3; for (let x = off - P; x < w + P; x += P) g.fillRect(x, yy - 1, P * 0.5, 2); }
    }
    if (roadTrafficAllowed(sceneryPreference('sprint8'))) traffic.draw(g, w, ty, ty+th, true);
    // start- en finishlijn (geblokte band)
    const finish = (x: number) => {
      const cw = 16 * s, rows = 6, rh = th / rows;
      for (let j = 0; j < rows; j++) for (let i = 0; i < 2; i++) { g.fillStyle = (i + j) % 2 ? '#fff' : '#000'; g.fillRect(x + (i * cw) / 2, ty + j * rh, cw / 2, rh); }
      g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 1; g.strokeRect(x, ty, cw, th);
    };
    const lijn = (rest: number) => finish(sprintLijnX(sprintVoorwielX(sx, s), rest) - 8*s);
    if (fase === 'prep' && f('_prepExact') <= 5) lijn(f('_prepExact'));
    if (fase === 'sprint' && f('_sprintT') < 1) lijn(-f('_sprintT'));
    if (fase === 'sprint' && f('_sprintT') >= 25) lijn(30-f('_sprintT'));
    if ((fase === 'rest' || fase === 'cool') && f('_pt') < 1) lijn(-f('_pt'));
    // renners
    const rider = (x: number, face: string, col: string, id: SpriteId, bottom = yw + 6 * s, size = 1) => {
      if (drawSprite(g, id, x, bottom, sprintRiderHeight(s) * size, true, 0, id === 'player' ? opts.rider : undefined)) return;
      g.font = `${Math.round(sprintRiderHeight(s) * size)}px serif`; g.textAlign = 'center'; g.textBaseline = 'bottom';
      g.shadowColor = col; g.shadowBlur = 20; g.fillText(face, x, bottom); g.shadowBlur = 0;
    };
    const intro = fase === 'warm' ? warmIntro(f('_el'), w, sx) : undefined;
    if (intro || oppOn) {
      const n = intro?.round ?? sprint;
      const depth = rivalDepth(n);
      rider(intro?.x ?? ox, S8RID[(n + 3) % S8RID.length]!, S8OC[(n + 2) % S8OC.length]!, intro?.id ?? sprintOpponent(n), yw + 6 * s + th * depth.offset, depth.scale);
    }
    if (sx < w + 120 * s) rider(sx, S8RID[0]!, '#ff2e97', 'player');
    // sirenes (alarm) en sprintflits
    if (alarm > 0.02) {
      for (let k = 0; k < 2; k++) {
        const ex = w / 2 + Math.sin(sec * 0.7 + k * 3) * w * 0.35;
        g.fillStyle = `rgba(255,240,180,${0.16 * alarm})`;
        g.beginPath(); g.moveTo(k ? w : 0, 0); g.lineTo(ex - w * 0.07, ty + th); g.lineTo(ex + w * 0.07, ty + th); g.closePath(); g.fill();
      }
      const on = Math.floor(sec * 4) % 2;
      for (const [x, rgb, lit] of [[0, '255,30,60', on], [w, '30,120,255', 1 - on]] as const) {
        const R = Math.max(w, h) * 0.7, al = 0.55 * alarm * (lit ? 1 : 0.25);
        const gr = g.createRadialGradient(x, h / 2, 0, x, h / 2, R);
        gr.addColorStop(0, `rgba(${rgb},${al})`); gr.addColorStop(0.5, `rgba(${rgb},${al * 0.35})`); gr.addColorStop(1, `rgba(${rgb},0)`);
        g.fillStyle = gr; g.fillRect(0, 0, w, h);
      }
    }
    if (flash > 0) { g.fillStyle = `rgba(255,255,255,${0.3 * flash})`; g.fillRect(0, 0, w, h); }
    const vg = g.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, h * 0.9);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.5)');
    g.fillStyle = vg; g.fillRect(0, 0, w, h);
  }

  function verhaalTekst(): void {
    verhaal.textContent = '';
    for (const r of regels.slice(-2)) {
      const regel = el('div', 's8-regel');
      const naam = el('b', undefined, `${dialogueEmoji(r.k)} ${S8_NAMEN[r.k] ?? r.k}: `.trimStart());
      naam.style.color = S8_KLEUR[r.k] ?? '#fff';
      regel.append(naam, document.createTextNode(r.tekst));
      verhaal.append(regel);
    }
  }

  let stopAnimation: (() => void) | undefined;
  return {
    el: root,
    plaatsKnoppen(knoppen, muziek = []) { radio.replaceChildren(...knoppen, ...muziek); },
    plaatsBedieningsrij(besturing) {
      // Niveau (▼/▲) en versnelling (SIM). Teksten zoals v1: MAKKELIJKER / MOEILIJKER.
      const knoppen = Array.from(besturing.querySelectorAll('button'));
      for (const b of knoppen) {
        if (b.textContent === '▼ NIV') b.textContent = '− MAKKELIJKER';
        if (b.textContent === '▲ NIV') b.textContent = '+ MOEILIJKER';
        if (b.textContent === '▼ G') b.dataset.groep = 'versnelling';
        if (b.textContent === '▲ G') b.dataset.groep = 'versnelling';
      }
      const minder = knoppen.find((b) => b.textContent?.includes('MAKKELIJKER'));
      const meer = knoppen.find((b) => b.textContent?.includes('MOEILIJKER'));
      const rij = el('div', 's8-niveau-rij');
      if (minder) rij.append(minder);
      rij.append(niveauTekst);
      if (meer) rij.append(meer);
      const gearRij = el('div', 's8-gear-rij');
      const gears = knoppen.filter((b) => b.dataset.groep === 'versnelling');
      if (gears[0]) gearRij.append(gears[0]);
      gearRij.append(gearTekst);
      if (gears[1]) gearRij.append(gears[1]);
      bedBalk.replaceChildren(rij, gearRij);
      bedBalk.dataset.versnelling = JSON.stringify(knoppen.filter((b) => b.dataset.groep === 'versnelling').map((b) => b.textContent));
    },
    update(fields) {
      const v = new Map<string, unknown>();
      for (const f of fields) v.set(f.key, f.value);
      laatsteVelden = v;
      if (!gestart) return;
      race.hidden = false;
      // De canvasbuffer blijft 1280x720; CSS schaalt hem naar het scherm.
      if (roadTrafficAllowed(sceneryPreference('sprint8'))) traffic.sync(Number(v.get('_el') ?? 0), Number(v.get('_D') ?? 0), canvas.width);
      // Niet op clientWidth/clientHeight baseren: die kunnen bij de eerste frame 0 zijn.
      const get = (k: string) => v.get(k);
      const fase = String(get('_fase') ?? 'warm');
      const doel = Number(get('doel') ?? 0);
      const pw = Number(get('power') ?? 0);
      const cad = Number(get('cadence') ?? 0);
      const zl = Number(get('_zl') ?? 0);
      // links: fase (v1 #stars en #wlabel)
      const sprintNr = Number(get('ronde') ?? 0);
      ronde.textContent = fase === 'warm' ? 'WARMING-UP' : fase === 'cool' ? 'COOLING-DOWN' : `RONDE ${sprintNr}/8`;
      const intro = fase === 'warm' ? warmIntro(Number(get('_el') ?? 0), canvas.width, Number(get('_sx') ?? 0)) : undefined;
      faseKlein.textContent = String(get('_faseLabel') ?? '') + (intro ? ' · ' + S8_NAMEN[intro.id] : fase === 'warm' || fase === 'cool' ? '' : ' · ' + S8_NAMEN[sprintOpponent(sprintNr)]);
      // v1 #sub: piek en gemiddelde van de lopende sprint
      subRegel.textContent = fase === 'sprint' ? `PIEK ${get('_sprintPiek') ?? 0} w · GEM ${get('_sprintGem') ?? 0} w` : '';
      // tegels
      eigenGeld.textContent = dollars(Number(get('score') ?? 0));
      tegenGeld.textContent = dollars(Number(get('_tegenScore') ?? 0));
      gearTekst.textContent = `G ${get('gear') ?? 12}`;
      faseW.w.textContent = String(get('tijd') ?? '—');
      faseW.t.querySelector('span')!.textContent = String(get('_tijdLabel') ?? 'FASE');
      vermW.w.innerHTML = `${Math.round(pw)} <i>w</i>`;
      vermW.w.style.color = pw >= doel ? '#5dff7a' : '#ff4d4d';
      pctW.w.innerHTML = `${get('pct') ?? 0} <i>%</i>`;
      pctW.t.querySelector('span')!.textContent = `DOEL % FTP · FTP ${get('ftp') ?? opts.ftp}`;
      cadW.w.innerHTML = `${Math.round(cad)} <i>rpm</i>`;
      speedW.w.textContent = speedText(get('speed'));
      cadW.w.style.color = cad >= zl ? '#5dff7a' : '#ff4d4d';
      // niveau (v1 #s8lvl)
      for (const b of bedBalk.querySelectorAll<HTMLElement>('[data-groep=versnelling]')) b.hidden = Number(get('_erg')) === 1;
      const lvl = Number(get('lvl') ?? 0);
      niveauTekst.textContent = `${lvl > 0 ? '+' : ''}${lvl} stap (${lvl * 5 > 0 ? '+' : ''}${lvl * 5}% FTP)`;
      // midden: boodschap
      const sprintT = Number(get('_sprintT') ?? 0);
      const prep = Number(get('_prepExact') ?? 0);
      if (fase === 'sprint') boodschap.textContent = sprintT < 1 ? 'START!' : '';
      else if (fase === 'prep') boodschap.textContent = prep <= 3 ? sprintAftelling(prep) : `STARTLIJN KOMT · DOEL ${doel} w`;
      else boodschap.textContent = intro ? `RONDE ${intro.round} · ${S8_NAMEN[intro.id]}` : '';
      const r = JSON.parse(String(get('_uitslag') ?? 'null'));
      const toonUitslag = !!r && (fase === 'rest' || fase === 'cool') && Number(get('_pt') ?? 0) < 15;
      uitslagPaneel.hidden = !toonUitslag;
      if (toonUitslag && r.n !== laatsteRonde) {
        laatsteRonde = r.n;
        uitslagTitel.textContent = `SPRINT ${r.n} · ${r.winnaar === 'jij' ? 'GEWONNEN!' : r.winnaar === 'tegenstander' ? `${S8_NAMEN[sprintOpponent(r.n)]} WINT` : 'GELIJKSPEL'}`;
        uitslagGeld.textContent = `JIJ +${dollars(r.score)} · TEGEN +${dollars(r.tegen)}`;
        uitslagInfo.textContent = `JIJ ${r.afstand.toFixed(1)} m · TEGEN ${r.tegenAfstand.toFixed(1)} m · VERSCHIL ${Math.abs(r.afstand-r.tegenAfstand).toFixed(1)} m (${r.achterstand.toFixed(1)}%)`;
        biljetten.replaceChildren();
        const aantal = r.score > 0 ? Math.min(24, Math.ceil(r.score / 100)) : 0;
        for (let i = 0; i < aantal; i++) {
          const biljet = el('span', 's8-biljet', i % 2 ? '$' : '💵');
          biljet.style.left = `${(i * 37) % 95}%`;
          biljet.style.animationDelay = `${i * 0.045}s`;
          biljetten.append(biljet);
        }
      }
      // tijdlijn: voortgang over het totaal
      const el8 = Number(get('_el') ?? 0);
      markering.style.left = `${Math.min(100, (el8 / S8_TOT) * 100)}%`;
      // verhaal
      const nr = Number(get('_regelNr') ?? 0);
      if (nr > regelNr) { regelNr = nr; regels.push({ k: String(get('_regelK')), tekst: String(get('_regelTekst')) }); verhaalTekst(); }
      // gewonnen sprint: viering (v1 celebrate('small', 'SPRINT GEWONNEN!'))
      const gw = Number(get('_gewonnenNr') ?? 0);
      if (gw > gewonnenNr) { gewonnenNr = gw; opts.onGewonnen?.(); }
      tekenScene();
      stopAnimation ??= spriteLoop(tekenScene);
    },
    dispose() { window.clearInterval(welkomTimer); stopAnimation?.(); },
  };
}
