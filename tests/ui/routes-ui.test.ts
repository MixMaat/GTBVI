// Routekiezer en routedetail (Fase B): lijst, zoeken, filter, import, onbekende gegevens, verwijderen.
import { describe, it, expect, afterEach } from 'vitest';
import { createApp, type App } from '../../src/app';
import { SimulatorAdapter } from '../../src/services/device/adapters/simulator';
import { ManualClock } from '../../src/core/clock';
import { openDb } from '../../src/services/storage/db';
import { createProfile, setActiveProfile } from '../../src/services/storage/rides';
import { freeRideModule } from '../../src/games/free-ride/game';
import { makeProfile, exportRoute } from '../../src/services/routes/creator';
import { setSceneryPreference } from '../../src/ui/scenery-627';
import { STANDAARD_ROUTE_DEFS } from '../../src/services/routes/standaard-routes';

let dbN = 0;
let app: App | null = null;
let db: IDBDatabase | null = null;
afterEach(() => { app?.shutdown(); db?.close(); app = null; db = null; setSceneryPreference('route','vice-city'); localStorage.removeItem('gtb-studio-inbox-v1:route:holland-test'); });

async function waitUntil(cond: () => boolean, ms = 2500): Promise<void> {
  const t0 = Date.now();
  while (!cond()) { if (Date.now() - t0 > ms) throw new Error('waitUntil: time-out'); await new Promise((r) => setTimeout(r, 5)); }
}
const btn = (t: string) => [...document.querySelectorAll('button')].find((b) => b.textContent === t) as HTMLButtonElement | undefined;
const kaarten = () => [...document.querySelectorAll('.route-kaart')] as HTMLButtonElement[];
/** Tekst van het bovenste (zichtbare) scherm: het laatst toegevoegde .screen-element. */
const scherm = () => { const all = [...document.querySelectorAll('.screen')]; return (all[all.length - 1] as HTMLElement | undefined) ?? null; };
const tekst = () => scherm()?.textContent ?? '';

async function start(): Promise<void> {
  document.body.innerHTML = '';
  const root = document.createElement('div'); document.body.appendChild(root);
  const clock = new ManualClock(0);
  const sim = new SimulatorAdapter(() => clock.now()); await sim.connect();
  db = await openDb(`routes-ui-${++dbN}`);
  const p = await createProfile(db, { name: 'R', kg: 75, ftp: 200 }); await setActiveProfile(db, p.id);
  app = createApp({ root, games: [freeRideModule], adapter: sim, clock, loopMs: null, db, wakeLockApi: undefined });
  await waitUntil(() => !!btn('ROUTE RIJDEN'));
}
async function openPicker(): Promise<void> {
  btn('ROUTE RIJDEN')!.click();
  await waitUntil(() => kaarten().length > 0);
}
const LAT = 1 / 111195;
function gpxXml(opts: { ele: boolean; name?: string; bad?: boolean }): string {
  if (opts.bad) return 'geen xml <<<';
  const pts = Array.from({ length: 8 }, (_, i) => {
    const hoogte = opts.ele ? `<ele>${i * 2}</ele>` : '';
    return `<trkpt lat="${(52 + i * 100 * LAT).toFixed(9)}" lon="5">${hoogte}</trkpt>`;
  }).join('');
  const naam = opts.name ? `<metadata><name>${opts.name}</name></metadata>` : '';
  return `<?xml version="1.0"?><gpx>${naam}<trk><trkseg>${pts}</trkseg></trk></gpx>`;
}
async function importeer(xml: string, naam: string, grootte?: number): Promise<void> {
  const invoer = document.querySelector('input[type=file]') as HTMLInputElement;
  const file = new File([xml], naam, { type: 'application/gpx+xml' });
  if (grootte !== undefined) Object.defineProperty(file, 'size', { value: grootte });
  Object.defineProperty(invoer, 'files', { value: [file], configurable: true });
  invoer.dispatchEvent(new Event('change'));
}

describe('ROUTE RIJDEN – startscherm en lijst', () => {
  it('het startscherm heeft de knop ROUTE RIJDEN én behoudt FREE RIDE (Free Ride is nog niet verwijderd)', async () => {
    await start();
    expect(btn('ROUTE RIJDEN')).toBeDefined();
    expect(btn('FREE RIDE')).toBeDefined();
  });

  it('de routekiezer toont de vier standaardroutes', async () => {
    await start(); await openPicker();
    expect(kaarten().length).toBe(4);
    expect(scherm()?.lastElementChild?.textContent).toBe('← Terug');
    expect(tekst()).toContain('Vice Mountain');
    expect(tekst()).toContain('Coral Hills');
  });

  it('zoeken op naam filtert de lijst', async () => {
    await start(); await openPicker();
    const zoek = document.querySelector('.route-zoek') as HTMLInputElement;
    zoek.value = 'ocean'; zoek.dispatchEvent(new Event('input'));
    expect(kaarten().length).toBe(1);
    expect(kaarten()[0]!.textContent).toContain('Ocean Crest');
  });

  it('filter op eigen GPX-routes toont een melding als er nog geen zijn', async () => {
    await start(); await openPicker();
    const type = document.querySelector('.route-type') as HTMLSelectElement;
    type.value = 'gpx'; type.dispatchEvent(new Event('change'));
    expect(kaarten().length).toBe(0);
    expect(tekst()).toContain('Geen routes gevonden');
  });

  it('afstandfilter sluit routes buiten het bereik uit', async () => {
    await start(); await openPicker();
    const af = document.querySelector('.route-afstand') as HTMLSelectElement;
    af.value = '10-'; af.dispatchEvent(new Event('change'));
    const verwacht = STANDAARD_ROUTE_DEFS.filter((r) => r.distanceM / 1000 > 10).map((r) => r.name).sort();
    expect(kaarten().map((k) => (k.querySelector('b')?.textContent ?? '')).sort()).toEqual(verwacht);
  });
});

describe('detail en onbekende gegevens', () => {
  it('opent een Studio-route met de opgeslagen voorkeursomgeving en laat die wijzigen', async () => {
    await start();
    localStorage.setItem('gtb-studio-inbox-v1:route:holland-test',exportRoute({...makeProfile('Polderrit',[{km:1,grade:0}]),preferredEnvironment:'holland'}));
    await openPicker();await waitUntil(()=>kaarten().some(k=>k.textContent!.includes('Polderrit')));
    kaarten().find(k=>k.textContent!.includes('Polderrit'))!.click();
    await waitUntil(()=>!!document.querySelector('[data-environment=holland]'));
    expect(document.querySelector('[data-environment=holland]')?.getAttribute('aria-pressed')).toBe('true');
    document.querySelector<HTMLButtonElement>('[data-environment=vice-city]')!.click();
    expect(document.querySelector('[data-environment=vice-city]')?.getAttribute('aria-pressed')).toBe('true');
  });
  it('standaardroute: stijging is "geschat uit routeprofiel", en er is geen kaart (geen coördinaten)', async () => {
    await start(); await openPicker();
    kaarten().find((k) => k.textContent!.includes('Vice Mountain'))!.click();
    await waitUntil(() => !!document.querySelector('.route-gegevens'));
    const t = document.querySelector('.route-gegevens')!.textContent!;
    expect(t).toContain('geschat uit routeprofiel');
    expect(tekst()).toContain('Geen kaart');
  });

  it('startknop is actief (ritstart: Fase C)', async () => {
    await start(); await openPicker();
    kaarten()[0]!.click();
    await waitUntil(() => !!btn('RIJD DEZE ROUTE'));
    expect(btn('RIJD DEZE ROUTE')!.disabled).toBe(false);
    expect(scherm()?.lastElementChild?.textContent).toBe('← Terug');
    expect([...document.querySelectorAll<HTMLButtonElement>('.gtb-environment-tile')].map(b=>b.dataset.environment)).toEqual(['vice-city','ocean-drive','suburbia','eindhoven','philips-stadion','holland','alkmaar','az-stadion','italy','france','colosseum','roubaix','rotterdam','de-kuip']);
    expect(document.querySelector<HTMLImageElement>('[data-environment="philips-stadion"] img')?.src).toContain('philips-stadion-quiet-preview.webp');
    expect(document.querySelector<HTMLImageElement>('[data-environment="eindhoven"] img')?.src).toContain('eindhoven-preview.webp');
  });
});

describe('GPX importeren', () => {
  it('GPX met hoogte: route verschijnt, stijging "gemeten", profiel en kaart zijn zichtbaar', async () => {
    await start(); await openPicker();
    await importeer(gpxXml({ ele: true, name: 'Heuvelrit' }), 'heuvel.gpx');
    await waitUntil(() => kaarten().some((k) => k.textContent!.includes('Heuvelrit')));
    kaarten().find((k) => k.textContent!.includes('Heuvelrit'))!.click();
    await waitUntil(() => !!document.querySelector('.route-gegevens'));
    expect(document.querySelector('.route-gegevens')!.textContent).toContain('(gemeten)');
    expect(document.querySelector('.route-profiel')).not.toBeNull();
    expect(document.querySelector('.route-kaart-canvas')).not.toBeNull();
  });

  it('GPX zonder hoogte: route verschijnt, stijging is "onbekend", melding en geen verzonnen profiel', async () => {
    await start(); await openPicker();
    await importeer(gpxXml({ ele: false, name: 'Zonder hoogte' }), 'zonder.gpx');
    await waitUntil(() => kaarten().some((k) => k.textContent!.includes('Zonder hoogte')));
    expect(kaarten().find((k) => k.textContent!.includes('Zonder hoogte'))!.textContent).toContain('stijging onbekend');
    kaarten().find((k) => k.textContent!.includes('Zonder hoogte'))!.click();
    await waitUntil(() => !!document.querySelector('.route-gegevens'));
    const t = tekst();
    expect(t).toContain('geen hoogtegegevens');
    expect(document.querySelector('.route-profiel')).toBeNull();
    expect(document.querySelector('.route-kaart-canvas')).not.toBeNull();   // coördinaten zijn er wel
  });

  it('ongeldige XML wordt geweigerd: geen nieuwe route', async () => {
    await start(); await openPicker();
    await importeer(gpxXml({ ele: true, bad: true }), 'kapot.gpx');
    await new Promise((r) => setTimeout(r, 60));
    expect(kaarten().length).toBe(4);
    expect(scherm()?.lastElementChild?.textContent).toBe('← Terug');
  });

  it('bestand groter dan 10 MB wordt geweigerd: geen nieuwe route', async () => {
    await start(); await openPicker();
    await importeer(gpxXml({ ele: true }), 'groot.gpx', 11 * 1024 * 1024);
    await new Promise((r) => setTimeout(r, 60));
    expect(kaarten().length).toBe(4);
    expect(scherm()?.lastElementChild?.textContent).toBe('← Terug');
  });

  it('een eigen route kan worden verwijderd', async () => {
    await start(); await openPicker();
    await importeer(gpxXml({ ele: true, name: 'Weg ermee' }), 'weg.gpx');
    await waitUntil(() => kaarten().some((k) => k.textContent!.includes('Weg ermee')));
    kaarten().find((k) => k.textContent!.includes('Weg ermee'))!.click();
    await waitUntil(() => !!btn('VERWIJDER ROUTE'));
    btn('VERWIJDER ROUTE')!.click();
    await waitUntil(() => !!btn('VERWIJDEREN'));       // bevestiging vereist
    btn('VERWIJDEREN')!.click();
    await waitUntil(() => kaarten().length === 4);
    expect(tekst()).not.toContain('Weg ermee');
  });
});
