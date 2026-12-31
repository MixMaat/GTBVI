import { setSceneryPreference } from './scenery-627';
import { studioInbox } from './studio-inbox';
import { environmentPicker } from './environment-picker';
// Routekiezer en routedetail (Fase B, ROUTE RIJDEN). Shell-laag: DOM en canvas. Geen spelgedrag.
// Vormgeving: vertrouwde Eigen Route-opzet (kaartjes, profiel, kaart). Ontbrekende gegevens: "onbekend".
// Nooit verzinnen: geen hoogte zonder hoogtegegevens, geen maximale helling zonder hoogteprofiel.
import type { Screen, Router } from '../core/router';
import type { Overlays } from '../core/overlays';
import { STANDAARD_ROUTE_DEFS } from '../services/routes/standaard-routes';
import { parseGpx, GPX_MAX_BYTES } from '../services/routes/gpx';
import { zoek, filter, sorteer, type RouteFilter, type RouteType, type SorteerSleutel } from '../services/routes/catalog';
import { bewaarRoute, alleEigenRoutes, verwijderRoute } from '../services/routes/store';
import { listRides, type RideRecord } from '../services/storage/rides';
import { Repo } from '../services/storage/db';
import './routes.css';
import { studioLinks } from './studio-links';
import { importRoute, exportRoute, downloadRoute, trackGpx } from '../services/routes/creator';
import { tekenRouteKaart } from './route-kaart';
import type { RouteDef } from '../services/routes/types';

export interface RouteScreensOpts {
  readonly router: Router;
  readonly overlays: Overlays;
  /** Opslag voor eigen routes. Zonder database: alleen standaardroutes, importeren uitgeschakeld. */
  readonly db: IDBDatabase | undefined;
  /** Start de rit op deze route (ROUTE RIJDEN, Fase C). */
  readonly onRide: (route: RouteDef) => void;
  /** Actief profiel: bepaalt welke ritten meetellen voor "laatst gereden". */
  readonly profileId: () => string | undefined;
  readonly rules?: () => HTMLElement;
  readonly signal?: AbortSignal;
}

const nl = (n: number, digits = 1) => n.toLocaleString('nl-NL', { maximumFractionDigits: digits, minimumFractionDigits: 0 });
const onbekend = (v: number | null, eenheid: string) => (v === null ? 'onbekend' : `${nl(v, 0)} ${eenheid}`);

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

/** Hoogteprofiel tekenen. Geen profiel = geen tekening (nooit een verzonnen lijn). */
function tekenProfiel(c: HTMLCanvasElement, r: RouteDef): void {
  const ctx = c.getContext?.('2d');
  if (!ctx || !r.profile || r.profile.d.length < 2) return;
  const W = c.width, H = c.height, pad = 6;
  const dMax = r.profile.d[r.profile.d.length - 1]!;
  const eMin = Math.min(...r.profile.e), eMax = Math.max(...r.profile.e);
  const span = eMax - eMin || 1;
  ctx.clearRect(0, 0, W, H);
  ctx.beginPath();
  r.profile.d.forEach((d, i) => {
    const x = pad + (d / dMax) * (W - 2 * pad);
    const y = H - pad - ((r.profile!.e[i]! - eMin) / span) * (H - 2 * pad);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.strokeStyle = '#ff2e88';
  ctx.lineWidth = 2;
  ctx.stroke();
}

/**
 * Miniatuur van het hoogteprofiel in de routekiezer (v1-stijl): het vlak is gekleurd naar de helling
 * van elk stuk: groen (vlak), teal (matig), bruin (steil), rood (zeer steil). Geen profiel = niets tekenen.
 */
function tekenMiniprofiel(c: HTMLCanvasElement, r: RouteDef): void {
  const ctx = c.getContext?.('2d');
  if (!ctx || !r.profile || r.profile.d.length < 2) return;
  const W = c.width, H = c.height, pad = 4;
  const dMax = r.profile.d[r.profile.d.length - 1]!;
  const eMin = Math.min(...r.profile.e), eMax = Math.max(...r.profile.e);
  const span = eMax - eMin || 1;
  const X = (d: number) => pad + (d / dMax) * (W - 2 * pad);
  const Y = (e: number) => H - pad - ((e - eMin) / span) * (H - 2 * pad);
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#0a0614'; ctx.fillRect(0, 0, W, H);
  const kleur = (g: number) => (g < 2 ? '#3f8a3a' : g < 5 ? '#2a7f8a' : g < 8 ? '#8a5a2a' : '#8a2a3a');
  const d = r.profile.d, e = r.profile.e;
  for (let i = 1; i < d.length; i++) {
    const dd = d[i]! - d[i - 1]!;
    const g = dd > 0 ? ((e[i]! - e[i - 1]!) / dd) * 100 : 0;
    ctx.beginPath();
    ctx.moveTo(X(d[i - 1]!), Y(e[i - 1]!));
    ctx.lineTo(X(d[i]!), Y(e[i]!));
    ctx.lineTo(X(d[i]!), H - pad);
    ctx.lineTo(X(d[i - 1]!), H - pad);
    ctx.closePath();
    ctx.fillStyle = kleur(Math.abs(g));
    ctx.fill();
  }
  ctx.beginPath();
  d.forEach((dv, i) => { if (i === 0) ctx.moveTo(X(dv), Y(e[i]!)); else ctx.lineTo(X(dv), Y(e[i]!)); });
  ctx.strokeStyle = '#f5f5f5'; ctx.lineWidth = 1.5; ctx.stroke();
}

/** Minimap tekenen uit coördinaten. Geen coördinaten = geen kaart. */
function tekenKaart(c: HTMLCanvasElement, r: RouteDef): void {
  const ctx = c.getContext?.('2d');
  if (!ctx || !r.geo || r.geo.length < 2) return;
  const W = c.width, H = c.height, pad = 8;
  const lats = r.geo.map((p) => p[0]), lons = r.geo.map((p) => p[1]);
  const midLat = (Math.min(...lats) + Math.max(...lats)) / 2;
  const kx = Math.cos((midLat * Math.PI) / 180);
  const xs = lons.map((lo) => lo * kx), ys = lats;
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const sc = Math.min((W - 2 * pad) / ((x1 - x0) || 1), (H - 2 * pad) / ((y1 - y0) || 1));
  ctx.clearRect(0, 0, W, H);
  ctx.beginPath();
  r.geo.forEach((p, i) => {
    const x = pad + (p[1] * kx - x0) * sc;
    const y = H - pad - (p[0] - y0) * sc;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.strokeStyle = '#00e5ff';
  ctx.lineWidth = 2;
  ctx.stroke();
}

/** Bestand inlezen als tekst, zonder bestandsbeperking op het inlezen zelf (grootte wordt eerst gecontroleerd). */
async function leesTekst(f: File): Promise<string> {
  if (typeof f.text === 'function') return f.text();
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(String(fr.result));
    fr.onerror = () => rej(fr.error);
    fr.readAsText(f);
  });
}

export function createRouteScreens(o: RouteScreensOpts) {
  let eigen: RouteDef[] = [];

  /** Tijdstip van de laatste rit per route (uit de ritgeschiedenis van het actieve profiel). */
  let laatst = new Map<string, number>();

  async function laadEigen(): Promise<void> {
    if (o.db) for (const item of studioInbox('route')) {
      try { const route = importRoute(item.text); await bewaarRoute(o.db, {...route,id:'studio-'+item.id}); localStorage.removeItem(item.key); }
      catch { o.overlays.toast('Studio-route niet geïmporteerd. Gebruik JSON-import.', 5000); }
    }
    eigen = o.db ? await alleEigenRoutes(o.db) : [];
    laatst = new Map();
    const pid = o.profileId();
    if (o.db && pid) {
      // listRides sorteert aflopend op starttijd: de eerste rit per route is de laatste
      for (const r of await listRides(new Repo<RideRecord, string>(o.db, 'rideHistory'), pid)) {
        if (r.routeId && !laatst.has(r.routeId)) laatst.set(r.routeId, r.startedAt);
      }
    }
  }

  /** Routekiezer: standaardroutes en eigen GPX-routes, met zoeken, filter en sortering. */
  // Herlaadt de lijst zodra de kiezer weer zichtbaar wordt (na het verwijderen van een route, of een import)
  let verversen: () => void = () => {};
  let detach: () => void = () => {};
  let refresh: () => void = () => {};
  const picker: Screen<void> = {
    id: 'routekiezer',
    onResume() { refresh(); },
    onLeave() { detach(); verversen=()=>{};refresh=()=>{}; },
    mount() {
      const s = el('section', 'screen routes');
      const terugKnop = el('button', 'gtb-back', '← Terug');
      terugKnop.addEventListener('click', () => void o.router.pop());
      s.append(el('h2', undefined, 'ROUTE RIJDEN'));
      s.append(el('div', 'route-intro', 'Kies een route om te rijden. Gegevens die ontbreken staan als "onbekend".'));

      const bar = el('div', 'route-bar');
      const zoekveld = el('input', 'route-zoek'); zoekveld.type = 'search'; zoekveld.placeholder = 'Zoek op naam';
      const type = el('select', 'route-type');
      for (const [v, t] of [['alle', 'Alle routes'], ['standaard', 'Standaardroutes'], ['gpx', 'Eigen routes']] as const) {
        const opt = el('option', undefined, t); opt.value = v; type.appendChild(opt);
      }
      const afstand = el('select', 'route-afstand');
      for (const [v, t] of [['alle', 'Alle afstanden'], ['0-5', '< 5 km'], ['5-10', '5–10 km'], ['10-', '> 10 km']] as const) {
        const opt = el('option', undefined, t); opt.value = v; afstand.appendChild(opt);
      }
      const hoogte = el('select', 'route-hoogte');
      for (const [v, t] of [['alle', 'Alle hoogtes'], ['0-100', '< 100 m'], ['100-300', '100–300 m'], ['300-', '> 300 m']] as const) {
        const opt = el('option', undefined, t); opt.value = v; hoogte.appendChild(opt);
      }
      const sorteerSel = el('select', 'route-sorteer');
      for (const [v, t] of [['afstand', 'Sorteer: afstand'], ['hoogte', 'Sorteer: hoogteverschil'], ['naam', 'Sorteer: naam'], ['laatst', 'Sorteer: laatst gereden']] as const) {
        const opt = el('option', undefined, t); opt.value = v; sorteerSel.appendChild(opt);
      }
      const richting = el('select', 'route-richting');
      for (const [v, t] of [['oplopend', 'oplopend'], ['aflopend', 'aflopend']] as const) {
        const opt = el('option', undefined, t); opt.value = v; richting.appendChild(opt);
      }
      bar.append(zoekveld, type, afstand, hoogte, sorteerSel, richting);
      s.append(bar);

      const importeer = el('button', 'route-import', 'GPX / JSON IMPORTEREN');
      const invoer = el('input'); invoer.type = 'file'; invoer.accept = '.gpx,.json,application/gpx+xml,application/json'; invoer.hidden = true;
      if (!o.db) { importeer.disabled = true; importeer.title = 'Opslag niet beschikbaar'; }
      importeer.addEventListener('click', () => invoer.click());
      invoer.addEventListener('change', async () => {
        const f = invoer.files?.[0];
        invoer.value = '';
        if (!f || !o.db) return;
        if (f.size > GPX_MAX_BYTES) { o.overlays.toast('Het GPX-bestand is groter dan 10 MB.', 5000); return; }
        const txt = await leesTekst(f);
        let r;
        try { r = f.name.toLowerCase().endsWith('.json') ? {ok:true as const,route:importRoute(txt),overgeslagenPunten:0} : parseGpx(txt, f.name); } catch(e) { o.overlays.toast(String(e),5000); return; }
        if (!r.ok) { o.overlays.toast(r.bericht, 5000); return; }
        await bewaarRoute(o.db, r.route);
        const notities = [r.route.hoogteNotitie, r.overgeslagenPunten > 0 ? `${r.overgeslagenPunten} ongeldige punten overgeslagen.` : null].filter(Boolean).join(' ');
        o.overlays.toast(`Route geïmporteerd: ${r.route.name}. ${notities}`, 6000);
        await laadEigen();
        render();
      });
      s.append(importeer, invoer);


      const lijst = el('div', 'route-lijst');
      s.append(lijst);
      const studio=el('div','training-studio-feature');studio.append(el('strong',undefined,'GTBVI STUDIO'),el('p',undefined,'Maak of wijzig routes in Studio. Opgeslagen routes worden automatisch geladen.'));studioLinks(studio,'route',false);s.append(studio);if(o.rules)s.append(o.rules());

      function render(): void {
        const alle: RouteDef[] = [...STANDAARD_ROUTE_DEFS, ...eigen];
        const [aMin, aMax] = afstand.value === 'alle' ? [undefined, undefined] : afstand.value.split('-').map((x) => (x === '' ? undefined : Number(x))) as [number | undefined, number | undefined];
        const [hMin, hMax] = hoogte.value === 'alle' ? [undefined, undefined] : hoogte.value.split('-').map((x) => (x === '' ? undefined : Number(x))) as [number | undefined, number | undefined];
        const f: { -readonly [K in keyof RouteFilter]: RouteFilter[K] } = { type: type.value as RouteType };
        if (aMin !== undefined) f.minKm = aMin;
        if (aMax !== undefined) f.maxKm = aMax;
        if (hMin !== undefined) f.minStijging = hMin;
        if (hMax !== undefined) f.maxStijging = hMax;
        const gefilterd = filter(zoek(alle, zoekveld.value), f);
        const gesorteerd = sorteer(gefilterd, sorteerSel.value as SorteerSleutel, richting.value as 'oplopend' | 'aflopend', laatst);
        lijst.textContent = '';
        if (gesorteerd.length === 0) { lijst.append(el('p', 'leeg', 'Geen routes gevonden met deze zoek- of filterinstellingen.')); return; }
        for (const r of gesorteerd) {
          const kaart = el('button', 'route-kaart');
          const heeftKaart = !!r.geo && r.geo.length >= 2;
          const mini = el('canvas', 'route-mini'); mini.width = 300; mini.height = heeftKaart ? 120 : 70;
          if (heeftKaart || r.profile) kaart.append(mini);
          else kaart.append(el('div', 'route-mini-leeg', 'Geen hoogteprofiel of kaart'));
          const kop = el('b', undefined, r.name);
          const meta = el('small', undefined,
            `${r.bron === 'standaard' ? 'Standaardroute' : r.fileName ? 'Geïmporteerd uit GPX' : 'Eigen route'} · ${nl(r.distanceM / 1000)} km · stijging ${onbekend(r.ascentM, 'm')}`);
          kaart.append(kop, meta);
          if (heeftKaart) queueMicrotask(() => tekenRouteKaart(mini, r.geo!));
          else if (r.profile) queueMicrotask(() => tekenMiniprofiel(mini, r));
          kaart.addEventListener('click', () => void o.router.push(detail(r), undefined));
          lijst.append(kaart);
        }
      }
      // "laatst gereden": meest recent bovenaan (aflopend); routes zonder rit staan altijd onderaan
      sorteerSel.addEventListener('change', () => {
        if (sorteerSel.value === 'laatst') richting.value = 'aflopend';
      });
      for (const c of [zoekveld, type, afstand, hoogte, sorteerSel, richting]) {
        c.addEventListener(c === zoekveld ? 'input' : 'change', render);
      }
      verversen = render;
      let running=false, again=false, closed=false;
      refresh=()=>{if(closed||o.signal?.aborted)return;if(running){again=true;return;}running=true;void laadEigen().then(()=>{if(!closed&&!o.signal?.aborted)verversen();}).catch(()=>{/* app may have closed */}).finally(()=>{running=false;if(again&&!closed){again=false;refresh();}});};
      const focus=()=>{if(!s.hidden)refresh();};const storage=(e:StorageEvent)=>{if(e.key===null||e.key.startsWith('gtb-studio-inbox-v1:route:'))focus();};const visibility=()=>{if(document.visibilityState==='visible')focus();};
      const opts=o.signal?{signal:o.signal}:undefined;window.addEventListener('focus',focus,opts);window.addEventListener('storage',storage,opts);document.addEventListener('visibilitychange',visibility,opts);
      detach=()=>{closed=true;window.removeEventListener('focus',focus);window.removeEventListener('storage',storage);document.removeEventListener('visibilitychange',visibility);};refresh();
      render();
      s.append(terugKnop);
      return s;
    },
  };

  /** Routedetail: gegevens, hoogteprofiel en kaart. Starten volgt in Fase C. */
  function detail(r: RouteDef): Screen<void> {
    return {
      id: `route:${r.id}`,
      mount() {
        const s = el('section', 'screen route-detail');
        s.append(el('h2', undefined, r.name));
        const tabel = el('table', 'route-gegevens');
        const rijen: [string, string][] = [
          ['Bron', r.bron === 'standaard' ? 'Standaardroute' : r.fileName ? 'Geïmporteerd uit GPX' : 'Eigen route'],
          ['Afstand', `${nl(r.distanceM / 1000, 2)} km`],
          ['Stijging', r.ascentM === null ? 'onbekend' : `${nl(r.ascentM, 0)} m${r.ascentBron === 'routeprofiel' ? ' (geschat uit routeprofiel)' : ' (gemeten)'}`],
          ['Daling', onbekend(r.descentM, 'm')],
          ['Maximale stijging', r.maxGradePct === null ? 'onbekend' : `${nl(r.maxGradePct, 1)} %`],
        ];
        for (const [k, v] of rijen) {
          const tr = el('tr'); tr.append(el('td', undefined, k), el('td', undefined, v)); tabel.append(tr);
        }
        s.append(tabel);
        if(r.description) s.append(el('p','notitie',r.description));

        if(r.segmentNames?.length && r.profile && r.segmentNames.length===r.profile.d.length-1){const list=el('ol');r.segmentNames.forEach((name,i)=>{const length=r.profile!.d[i+1]!-r.profile!.d[i]!;const grade=(r.profile!.e[i+1]!-r.profile!.e[i]!)/length*100;list.append(el('li',undefined,`${name} · ${length} m · ${grade.toFixed(1)}%`));});s.append(list);}
        if (r.hoogteNotitie) s.append(el('p', 'notitie', r.hoogteNotitie));

        const profiel = el('canvas', 'route-profiel'); profiel.width = 300; profiel.height = 90;
        if (r.profile) { s.append(el('h3', undefined, 'Hoogteprofiel')); s.append(profiel); }
        else s.append(el('p', 'geen', 'Geen hoogteprofiel: deze route heeft geen hoogtegegevens.'));

        const kaartEl = el('canvas', 'route-kaart-canvas'); kaartEl.width = 300; kaartEl.height = 200;
        if (r.geo) { s.append(el('h3', undefined, 'Kaart')); s.append(kaartEl); }
        else s.append(el('p', 'geen', 'Geen kaart: deze route heeft geen coördinaten.'));

        if(r.preferredEnvironment)setSceneryPreference('route',r.preferredEnvironment);
        s.append(environmentPicker('route'));
        const start = el('button', 'p', 'RIJD DEZE ROUTE');
        start.addEventListener('click', () => o.onRide(r));
        s.append(start);
        const json=el('button',undefined,'EXPORT JSON');json.onclick=()=>downloadRoute(r.name,exportRoute(r),'json');s.append(json);
        if(r.geo){const gpx=el('button',undefined,'EXPORT GPX');gpx.onclick=()=>downloadRoute(r.name,trackGpx(r.name,r.geo!.map((p,i)=>({lat:p[0],lng:p[1],ele:r.profile?.e[i]??null}))),'gpx');s.append(gpx);}

        const terug = el('button', 'gtb-back', '← Terug');
        terug.addEventListener('click', () => void o.router.pop());

        if (r.bron === 'gpx' && o.db) {
          const weg = el('button', 'verwijder', 'VERWIJDER ROUTE');
          weg.addEventListener('click', async () => {
            const ja = await o.overlays.modal({ title: 'Route verwijderen?', text: 'Weet je zeker dat je deze route wilt verwijderen? Opgeslagen ritten blijven bewaard.', yesLabel: 'VERWIJDEREN', noLabel: 'ANNULEREN' });
            if (!ja) return;
            await verwijderRoute(o.db!, r.id);
            o.overlays.toast('Route verwijderd.', 2500);
            await o.router.pop();
          });
          s.append(weg);
        }
        s.append(terug);
        queueMicrotask(() => { tekenProfiel(profiel, r); tekenKaart(kaartEl, r); });
        return s;
      },
    };
  }

  return { picker };
}
