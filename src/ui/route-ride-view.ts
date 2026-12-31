import { DynamicDialogue, measured } from '../core/dynamic-dialogue';
// ROUTE RIJDEN – het actieve ritscherm, compact voor één mobiel scherm (UI-laag, geen rekenlogica).
// Volgorde: helling en 4 tegels · minimap (met zoom) en muziek/resterende afstand · segmenten · melding en routenaam
// · hoogteprofiel · schakelbediening. De navigatieknoppen staan in de app, onderaan het scherm.
// Ontbrekende gegevens: melding of streepje, nooit verzinnen. Kaarttegels: OpenStreetMap, zonder internet alleen het spoor.
import type { RouteDef } from '../services/routes/types';
import { segmentenVan, type Segment } from '../services/routes/segmenten';
import { formatTijd, resttijdSec } from '../services/routes/eind';
import type { RiderId } from './rider-choice';
import { drawScenery } from './scenery';
import { createOncomingTraffic, roadTrafficAllowed } from './oncoming-traffic';
import { showRecentDialogue } from './recent-dialogue';
import { sceneryPreference, sceneryTravelOffset } from './scenery-627';
import { drawSprite } from './sprites';
import './routes.css';
import './ritscherm.css';

const TILE = 256;
const TILE_CACHE_MAX = 300;
const TILE_URL = (z: number, x: number, y: number) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;

export interface RouteRideView {
  readonly el: HTMLElement;
  /** Muziek-knoppen rechts naast de minimap; de stopknop staat in de navigatierij. */
  plaatsKnoppen(knoppen: readonly HTMLElement[], muziek?: readonly HTMLElement[]): void;
  /** Schakelbediening (▼ G, versnelling, ▲ G, snelheid) in één rij onderaan het beeld. */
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

/** Kleur van een helling, zoals in v1 (colr): groen < 3, geel < 6, oranje < 9, rood daarboven. */
export function hellingKleur(g: number): string {
  return g < 3 ? '#5dff7a' : g < 6 ? '#ffe066' : g < 9 ? '#ff8a3d' : '#ff4d4d';
}

/** Web-Mercator-pixel op zoomniveau z. */
function wereldPx(lat: number, lon: number, z: number): { x: number; y: number } {
  const s = TILE * 2 ** z;
  const sin = Math.sin((lat * Math.PI) / 180);
  return { x: ((lon + 180) / 360) * s, y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * s };
}

const fmtKm = (m: number) => `${(m / 1000).toFixed(m >= 10000 ? 0 : 2)} km`;

export function createRouteRideView(route: RouteDef, rider?: RiderId): RouteRideView {
  const segs: Segment[] = segmentenVan(route);
  const total = route.distanceM;

  // ---- DOM ----
  const root = el('div', 'route-ride-view rv-view');

  // Rij 1: helling en de vier belangrijkste waarden
  const statRij = el('div', 'rv-stats');
  const gblok = el('div', 'rv-gblok');
  const wanted = el('div', 'rv-wanted', '0.0%');
  const wlabel = el('div', 'rv-wlabel', 'SEGMENT 1');
  gblok.append(wanted, wlabel);
  const tegels = el('div', 'rv-tegels');
  const waarden: Record<string, HTMLElement> = {};
  for (const [key, label] of [['afstand', 'AFSTAND'], ['vermogen', 'VERMOGEN'], ['ftp', '% FTP'], ['cadans', 'CADANS']] as const) {
    const t = el('div', 'rr-stat');
    t.append(el('span', undefined, label));
    const w = el('b', undefined, '—');
    t.append(w);
    waarden[key] = w;
    tegels.append(t);
  }
  statRij.append(gblok, tegels);
  root.append(statRij);

  // Rij 2: minimap met zoom, en rechts muziek en resterende afstand
  const kaartRij = el('div', 'rv-kaartrij');
  const kaartBlok = el('div', 'rv-minimap');
  const kaartC = el('canvas'); kaartC.width = 240; kaartC.height = 240;
  const zoomIn = el('button', undefined, '+');
  const zoomUit = el('button', undefined, '−');
  const zoomBlok = el('div', 'rv-zoom');
  zoomBlok.append(zoomIn, zoomUit);
  kaartBlok.append(kaartC, zoomBlok);
  const rechts = el('div', 'rv-rechts');
  const knopRij = el('div', 'rv-knoppen');
  const muziekRij = el('div', 'rv-muziek');
  const eindBlok = el('div', 'rv-eind');
  const eindAfstand = el('b', undefined, '—');
  const eindTijd = el('b', undefined, '—');
  eindBlok.append(el('span', undefined, 'NOG TE RIJDEN'), eindAfstand, el('span', undefined, 'CA. TIJD TOT EIND'), eindTijd);
  rechts.append(knopRij, muziekRij, eindBlok);
  if (route.geo) kaartRij.append(kaartBlok);
  else kaartRij.append(el('p', 'rv-geen', 'Geen kaart: deze route heeft geen coördinaten.'));
  kaartRij.append(rechts);
  root.append(kaartRij);
  const scene = el('canvas', 'rv-scene'); scene.width=640; scene.height=180; root.append(scene);
  const environment = sceneryPreference('route');
  const traffic = createOncomingTraffic();

  // Rij 3: segmenten (NU, STRAKS, STRAKS)
  const segRij = el('div', 'rv-segs');
  const segKaarten = [0, 1, 2].map((i) => {
    const k = el('div', 'rv-seg');
    k.style.borderLeft = '5px solid #5dff7a';
    const lbl = el('span', 'rv-seg-lbl', ['NU','STRAKS','DAARNA'][i]!);
    const pct = el('div', 'rv-seg-pct', '—');
    const naam = el('div', 'rv-seg-naam', '');
    const extra = el('div', 'rv-seg-extra', '');
    k.append(lbl, pct, naam, extra);
    segRij.append(k);
    return { k, pct, naam, extra };
  });
  root.append(segRij);

  // Rij 4: melding en routenaam
  const dialogue = new DynamicDialogue();
  const bericht = el('div', 'rv-msg', 'JE ROUTE IS GESTART. RIJ JE EIGEN TEMPO.');
  const sub = el('div', 'rv-sub', route.name.toUpperCase());
  root.append(bericht, sub);

  // Rij 5: hoogteprofiel
  const profC = el("canvas", "rv-profiel"); profC.width = 360; profC.height = 95;
  const profielWrap = el('div', 'rv-profile-wrap');
  if (route.profile) profielWrap.append(profC);
  else profielWrap.append(el('p', 'rv-geen', 'Geen hoogteprofiel: deze route heeft geen hoogtegegevens. De trainer rijdt vlak (0 %).'));
  root.append(profielWrap);

  // Rij 6: schakelbediening (de knoppen komen via plaatsBedieningsrij)
  const balk = el('div', 'rv-balk');
  const gSnelheid = el('span', 'rv-gbox', '0.0 km/u');
  const gVersnelling = el('span', 'rv-gbox', 'G 12');
  balk.append(gVersnelling, gSnelheid);
  root.append(balk);

  // ---- toestand ----
  let voortgang = 0;         // 0..1
  let x = 0;                 // afstand (m)
  let helling: number | null = null;
  let zoomDelta = 0;
  let fitZoom = 1;
  let fitBerekend = false;
  let heeftTegels = false;
  let geldig = true;
  const tegelCache = new Map<string, HTMLImageElement>();

  // ---- tegels (OpenStreetMap, zoals v1; zonder internet alleen het spoor) ----
  function tegel(z: number, tx: number, ty: number): HTMLImageElement | null {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
    const n = 2 ** z;
    const wx = ((tx % n) + n) % n;
    if (ty < 0 || ty >= n) return null;
    const key = `${z}/${wx}/${ty}`;
    let im = tegelCache.get(key);
    if (!im) {
      im = new Image();
      im.onload = () => { if (geldig) teken(); };
      im.src = TILE_URL(z, wx, ty);
      tegelCache.set(key, im);
      if (tegelCache.size > TILE_CACHE_MAX) tegelCache.delete(tegelCache.keys().next().value as string);
    }
    return im.complete && im.naturalWidth > 0 ? im : null;
  }

  function profHoogte(dist: number): number {
    const pr = route.profile!;
    let i = 0;
    while (i < pr.d.length - 2 && pr.d[i + 1]! < dist) i++;
    return pr.e[i]!;
  }

  // ---- profiel: kleurvakken per segment, witte lijn, gereden deel cyaan, gespiegelde fietser ----
  function tekenProfiel(): void {
    const pr = route.profile;
    if (!pr || pr.d.length < 2) return;
    const g = profC.getContext?.('2d');
    if (!g) return;
    const W = profC.width, H = profC.height;
    const L = 14, R = 14, T = 20, B = H - 18;
    const tot = pr.d[pr.d.length - 1]!;
    const hs = pr.e;
    const minH = Math.min(0, ...hs) - 0.5, maxH = Math.max(1, ...hs) * 1.08;
    const PW = W - L - R, PH = B - T;
    const X = (d: number) => L + (PW * d) / tot;
    const Y = (h: number) => T + PH * (1 - (h - minH) / (maxH - minH));
    g.clearRect(0, 0, W, H);
    g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, 0, W, H);
    for (const s of segs) {
      g.fillStyle = hellingKleur(s.gradePct) + '66';
      g.beginPath();
      g.moveTo(X(s.startM), Y(profHoogte(s.startM)));
      pr.d.forEach((d, i) => { if (d >= s.startM && d <= s.startM + s.lenM) g.lineTo(X(d), Y(pr.e[i]!)); });
      g.lineTo(X(Math.min(tot, s.startM + s.lenM)), B); g.lineTo(X(s.startM), B); g.closePath(); g.fill();
    }
    g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath();
    pr.d.forEach((d, i) => (i ? g.lineTo(X(d), Y(pr.e[i]!)) : g.moveTo(X(d), Y(pr.e[i]!))));
    g.stroke();
    const xPos = voortgang * tot;
    g.strokeStyle = '#00f0ff'; g.lineWidth = 3; g.shadowColor = '#00f0ff'; g.shadowBlur = 8; g.beginPath();
    let eerste = true;
    for (let i = 0; i < pr.d.length; i++) { if (pr.d[i]! > xPos) break; if (eerste) g.moveTo(X(pr.d[i]!), Y(pr.e[i]!)); else g.lineTo(X(pr.d[i]!), Y(pr.e[i]!)); eerste = false; }
    g.stroke(); g.shadowBlur = 0;
    g.strokeStyle='#fff'; g.lineWidth=2; g.beginPath(); g.moveTo(X(xPos),T); g.lineTo(X(xPos),B); g.stroke();
    g.font = '10px sans-serif'; g.fillStyle = '#ddd';
    g.textAlign = 'left'; g.fillText('0 km', L, B - 4);
    g.textAlign = 'right'; g.fillText(fmtKm(tot), W - R, B - 4);
  }

  // ---- minimap (volgt de fietser; zoom ±) ----
  function tekenKaart(): void {
    const gp = route.geo;
    if (!gp || gp.length < 2) return;
    const g = kaartC.getContext?.('2d');
    if (!g) return;
    // Match the actual map slot in landscape, without stretching square map tiles.
    const landscape = typeof matchMedia==='function' && matchMedia('(orientation:landscape)').matches;
    const width=landscape?Math.max(1,Math.round(kaartBlok.clientWidth||240)):240;
    const height=landscape?Math.max(1,Math.round(kaartBlok.clientHeight||240)):240;
    if(kaartC.width!==width||kaartC.height!==height){kaartC.width=width;kaartC.height=height;fitBerekend=false;}
    const W = kaartC.width, H = kaartC.height;
    const lats = gp.map((p) => p[0]), lons = gp.map((p) => p[1]);
    const minLa = Math.min(...lats), maxLa = Math.max(...lats), minLo = Math.min(...lons), maxLo = Math.max(...lons);
    if (!fitBerekend) {
      fitZoom = 1;
      for (let zz = 18; zz >= 1; zz--) {
        const a = wereldPx(maxLa, minLo, zz), b = wereldPx(minLa, maxLo, zz);
        if (b.x - a.x <= W - 24 && b.y - a.y <= H - 24) { fitZoom = zz; break; }
      }
      fitBerekend = true;
    }
    const z = Math.max(1, Math.min(18, fitZoom + zoomDelta));
    const fi = voortgang * (gp.length - 1), i0 = Math.floor(fi), i1 = Math.min(gp.length - 1, i0 + 1), t = fi - i0;
    const la = gp[i0]![0] + (gp[i1]![0] - gp[i0]![0]) * t, lo = gp[i0]![1] + (gp[i1]![1] - gp[i0]![1]) * t;
    const c = wereldPx(la, lo, z);
    const ox = c.x - W / 2, oy = c.y - H / 2;
    g.fillStyle = '#0a0614'; g.fillRect(0, 0, W, H);
    heeftTegels = false;
    const tx0 = Math.floor(ox / TILE), tx1 = Math.floor((ox + W) / TILE);
    const ty0 = Math.max(0, Math.floor(oy / TILE)), ty1 = Math.min(2 ** z - 1, Math.floor((oy + H) / TILE));
    for (let ty = ty0; ty <= ty1; ty++) {
      for (let tx = tx0; tx <= tx1; tx++) {
        const im = tegel(z, tx, ty);
        if (im) { g.drawImage(im, tx * TILE - ox, ty * TILE - oy, TILE, TILE); heeftTegels = true; }
      }
    }
    const P = (lat: number, lon: number) => { const p = wereldPx(lat, lon, z); return [p.x - ox, p.y - oy] as const; };
    g.lineJoin = 'round'; g.lineCap = 'round';
    g.beginPath(); gp.forEach((p, i) => { const [px, py] = P(p[0], p[1]); if (i) g.lineTo(px, py); else g.moveTo(px, py); });
    g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 5; g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 2.5; g.stroke();
    g.beginPath();
    for (let i = 0; i <= i0; i++) { const [px, py] = P(gp[i]![0], gp[i]![1]); if (i) g.lineTo(px, py); else g.moveTo(px, py); }
    const [mx, my] = P(la, lo); g.lineTo(mx, my);
    g.strokeStyle = '#00f0ff'; g.lineWidth = 3.5; g.stroke();
    g.beginPath(); g.arc(mx, my, 5, 0, Math.PI * 2); g.fillStyle = '#ff2e88'; g.fill();
    if (heeftTegels) {
      g.font = '10px sans-serif'; const tw = g.measureText('© OpenStreetMap').width + 6;
      g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, H - 13, tw, 13);
      g.fillStyle = '#d8d8d8'; g.fillText('© OpenStreetMap', 3, H - 3);
    }
  }

  // ---- tekst en waarden ----
  function vulTekst(fields: ReadonlyArray<{ readonly key: string; readonly value: unknown }>): void {
    const get = (k: string) => fields.find((f) => f.key === k)?.value;
    const huidig = segs.findIndex((s) => x >= s.startM && x < s.startM + s.lenM);
    const iSeg = huidig === -1 ? Math.max(0, segs.length - 1) : huidig;
    const seg = segs[iSeg];
    const hNu = helling ?? (seg ? seg.gradePct : 0);
    wanted.textContent = `${hNu > 0 ? '+' : ''}${hNu.toFixed(1)}%`;
    wlabel.textContent = seg ? `SEGMENT ${iSeg + 1}` : 'VLAK';
    const rest = seg ? Math.max(0, seg.startM + seg.lenM - x) : 0;
    segKaarten.forEach((kaart, j) => {
      const s = segs[iSeg + j];
      kaart.k.style.borderLeft = `5px solid ${s ? hellingKleur(s.gradePct) : '#5dff7a'}`;
      kaart.pct.textContent = s ? `${s.gradePct > 0 ? '+' : ''}${s.gradePct}%` : '—';
      kaart.naam.textContent = s ? (route.segmentNames?.[iSeg+j] ?? `Segment ${iSeg + j + 1}`) : '';
      kaart.extra.textContent = s ? (j === 0 ? `nog ${Math.round(rest)} m` : `${Math.round(s.lenM)} m`) : '';
    });
    waarden.afstand!.textContent = fmtKm(x);
    waarden.vermogen!.textContent = `${get('power') ?? '—'} W`;
    waarden.ftp!.textContent = `${get('pctFtp') ?? '—'} %`;
    waarden.cadans!.textContent = `${get('cadence') ?? '—'} rpm`;
    const restM = Math.max(0, total - x);
    eindAfstand.textContent = fmtKm(restM);
    const snelheid = get('speed');
    const rt = resttijdSec(restM, snelheid === null || snelheid === undefined ? null : Number(snelheid));
    eindTijd.textContent = rt === null ? '—' : formatTijd(rt);
    const sp = Number(get('speed')) || 0;
    gSnelheid.textContent = `${sp.toFixed(1)} km/u`;
    gVersnelling.textContent = `G ${get('gear') ?? '—'}`;
    const say = (key:string, lines:string[], urgent=false) => dialogue.update(Number(get('_rideElapsed') ?? 0),key,lines,urgent,18);
    const cadence = get('cadence');
    showRecentDialogue(bericht, Number(get('_done')) === 1 ? say('done',['🎙️ Route uitgereden!'],true)
      : restM < 500 && total > 500 ? say('finish',['🎙️ De finish komt in zicht.','🎙️ Nog een klein stukje van je route.'],true)
      : Number(get('_geenHoogte')) === 1 ? say('flatUnknown',['🎙️ Geen hoogtegegevens. Rijd je eigen tempo.','🎙️ Deze route wordt vlak gereden.'],true)
      : hNu >= 4 ? say('climb',['🎙️ Klim voor je. Kies een passend verzet.','🎙️ Blijf soepel draaien op de helling.'])
      : hNu <= -3 ? say('descent',['🎙️ Afdaling. Laat je benen even ontspannen.','🎙️ De route loopt omlaag.'])
      : measured(cadence) && cadence > 0 && cadence < 60 ? say('cadence',['🎙️ Lage cadans. Schakel desgewenst lichter.','🎙️ Zoek een comfortabel trapritme.'])
      : segs[iSeg+1] && rest < 150 && segs[iSeg+1]!.gradePct >= 4 ? say('nextClimb',['🎙️ Er komt een klim aan. Bereid je verzet voor.'])
      : say('steady',['🎙️ Rijd je eigen tempo.','🎙️ Houd een ritme aan dat bij je past.','🎙️ Geniet van de route.']));
  }

  function teken(): void {
    if (!geldig) return;
    tekenProfiel();
    tekenKaart();
    const ctx = scene.getContext('2d');
    if (ctx) {
      const landscape=typeof matchMedia==='function' && matchMedia('(orientation:landscape)').matches;
      const h=landscape?270:180;
      if(scene.height!==h)scene.height=h;
      ctx.clearRect(0,0,640,h);
      const roadTop = Math.round(h*95/180), roadBottom = Math.round(h*160/180);
      if (drawScenery(ctx,640,h,roadTop,roadBottom,sceneryTravelOffset('route',x*2),false,environment)) {
        if (roadTrafficAllowed(environment)) traffic.draw(ctx,640,roadTop,roadBottom,false);
        drawSprite(ctx,'player',220,Math.round(h*151/180),Math.round(h*.4),false,0,rider);
      }
    }
  }

  zoomIn.addEventListener('click', () => { zoomDelta = Math.min(4, zoomDelta + 1); teken(); });
  zoomUit.addEventListener('click', () => { zoomDelta = Math.max(-4, zoomDelta - 1); teken(); });


  return {
    el: root,
    plaatsKnoppen(knoppen, muziek) { knopRij.replaceChildren(...knoppen); if (muziek) muziekRij.replaceChildren(...muziek); },
    plaatsBedieningsrij(besturing) {
      // ▼ G, versnelling, ▲ G, snelheid: de knoppen blijven dezelfde elementen (hun handlers blijven werken)
      const knoppen = Array.from(besturing.querySelectorAll('button'));
      const [omlaag, omhoog] = [knoppen[0], knoppen[1]];
      balk.replaceChildren(...[omlaag, gVersnelling, omhoog, gSnelheid].filter((n): n is HTMLElement => !!n));
    },
    update(fields) {
      const get = (k: string) => fields.find((f) => f.key === k)?.value;
      x = Number(get('_x') ?? 0);
      if (roadTrafficAllowed(environment)) traffic.sync(Number(get('_rideElapsed') ?? 0), x*2, scene.width);
      voortgang = total > 0 ? Math.max(0, Math.min(1, x / total)) : 0;
      const g = get('grade');
      helling = typeof g === 'string' ? parseFloat(g) : null;
      vulTekst(fields);
      teken();

    },
    dispose() { geldig = false; tegelCache.clear(); },
  };
}
