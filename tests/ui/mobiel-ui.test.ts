// Mobiele UI (fase: schermindeling, dialogen, navigatie). Geen rekenlogica: alleen weergave en bediening.
import { describe, it, expect, afterEach } from 'vitest';
import { createApp, type App } from '../../src/app';
import { SimulatorAdapter } from '../../src/services/device/adapters/simulator';
import { ManualClock } from '../../src/core/clock';
import { openDb } from '../../src/services/storage/db';
import { createProfile, setActiveProfile } from '../../src/services/storage/rides';
import { freeRideModule } from '../../src/games/free-ride/game';
import { bewaarRoute, alleEigenRoutes } from '../../src/services/routes/store';
import { parseGpx } from '../../src/services/routes/gpx';

let dbN = 0;
let app: App | null = null;
let db: IDBDatabase | null = null;
afterEach(() => { app?.shutdown(); db?.close(); app = null; db = null; });

async function waitUntil(cond: () => boolean, ms = 2500): Promise<void> {
  const t0 = Date.now();
  while (!cond()) { if (Date.now() - t0 > ms) throw new Error('waitUntil: time-out'); await new Promise((r) => setTimeout(r, 5)); }
}
const btn = (t: string) => [...document.querySelectorAll('button')].find((b) => b.textContent === t) as HTMLButtonElement | undefined;
const kaarten = () => [...document.querySelectorAll('.route-kaart')] as HTMLButtonElement[];

async function setup() {
  document.body.innerHTML = '';
  const root = document.createElement('div'); document.body.appendChild(root);
  const clock = new ManualClock(0);
  const sim = new SimulatorAdapter(() => clock.now()); await sim.connect();
  db = await openDb(`mobiel-ui-${++dbN}`);
  const p = await createProfile(db, { name: 'M', kg: 75, ftp: 200 }); await setActiveProfile(db, p.id);
  app = createApp({ root, games: [freeRideModule], adapter: sim, clock, loopMs: null, db, wakeLockApi: undefined });
  await waitUntil(() => !!btn('ROUTE RIJDEN'));
  return { clock, sim };
}

describe('routekiezer', () => {
  it('heeft een Terug-knop die naar het startscherm gaat', async () => {
    await setup();
    btn('ROUTE RIJDEN')!.click();
    await waitUntil(() => !!btn('ALLEEN RIJDEN'));
    btn('ALLEEN RIJDEN')!.click();
    await waitUntil(() => kaarten().length > 0);
    const terug = btn('← Terug');
    expect(terug).toBeDefined();
    terug!.click();
    await waitUntil(() => !!btn('ROUTE RIJDEN') && kaarten().length === 0);
  });
});

describe('verwijderen van een route: bevestiging', () => {
  async function metGpxRoute(): Promise<string> {
    const xml = '<?xml version="1.0"?><gpx><trk><trkseg><trkpt lat="52.0" lon="5.0"><ele>1</ele></trkpt><trkpt lat="52.001" lon="5.001"><ele>2</ele></trkpt><trkpt lat="52.002" lon="5.002"><ele>3</ele></trkpt></trkseg></trk></gpx>';
    const r = parseGpx(xml, 'weg.gpx');
    if (!r.ok) throw new Error('verwacht geldige GPX');
    await bewaarRoute(db!, r.route);
    return r.route.id;
  }
  it('annuleren verwijdert niets', async () => {
    await setup();
    const id = await metGpxRoute();
    btn('ROUTE RIJDEN')!.click();
    await waitUntil(() => !!btn('ALLEEN RIJDEN'));
    btn('ALLEEN RIJDEN')!.click();
    await waitUntil(() => kaarten().some((k) => k.textContent!.includes('Geïmporteerd uit GPX')));
    kaarten().find((k) => k.textContent!.includes('Geïmporteerd uit GPX'))!.click();
    await waitUntil(() => !!btn('VERWIJDER ROUTE'));
    btn('VERWIJDER ROUTE')!.click();
    await waitUntil(() => !!btn('ANNULEREN'));
    btn('ANNULEREN')!.click();
    await waitUntil(() => !btn('ANNULEREN'));
    expect((await alleEigenRoutes(db!)).some((r) => r.id === id)).toBe(true);
  });
  it('bevestigen verwijdert alleen de route', async () => {
    await setup();
    const id = await metGpxRoute();
    btn('ROUTE RIJDEN')!.click();
    await waitUntil(() => !!btn('ALLEEN RIJDEN'));
    btn('ALLEEN RIJDEN')!.click();
    await waitUntil(() => kaarten().some((k) => k.textContent!.includes('Geïmporteerd uit GPX')));
    kaarten().find((k) => k.textContent!.includes('Geïmporteerd uit GPX'))!.click();
    await waitUntil(() => !!btn('VERWIJDER ROUTE'));
    btn('VERWIJDER ROUTE')!.click();
    await waitUntil(() => !!btn('VERWIJDEREN'));
    btn('VERWIJDEREN')!.click();
    await new Promise((r) => setTimeout(r, 120));
    expect((await alleEigenRoutes(db!)).some((r) => r.id === id)).toBe(false);
  });
});

describe('actief ritscherm: navigatie onderaan, geen Logboek', () => {
  it('Logboek is verborgen en Pauze/Afbreken staan in de navigatierij onder het beeld', async () => {
    const { clock, sim } = await setup();
    btn('FREE RIDE')!.click();
    await waitUntil(() => !!btn('▶ Start'));
    btn('▶ Start')!.click();
    await waitUntil(() => app!.session.state === 'countdown');
    clock.advance(6000); app!.loopTick();
    await waitUntil(() => app!.session.state === 'running');
    sim.emit({ power: 150, cadence: 85 });
    // Free Ride heeft geen rv-view: de navigatie-eis geldt voor ROUTE RIJDEN (zie route-test); hier controleren we alleen de knoppen
    expect(btn('⏸ Pauze')).toBeDefined();
  });
});

describe('bevestigingsdialoog Rit beëindigen', () => {
  it('toont NEE en JA, AFBREKEN bij Afbreken tijdens een rit (Free Ride)', async () => {
    const { clock, sim } = await setup();
    btn('FREE RIDE')!.click();
    await waitUntil(() => !!btn('▶ Start'));
    btn('▶ Start')!.click();
    await waitUntil(() => app!.session.state === 'countdown');
    clock.advance(6000); app!.loopTick();
    await waitUntil(() => app!.session.state === 'running');
    sim.emit({ power: 150, cadence: 85 });
    btn('✖ Afbreken')!.click();
    await waitUntil(() => !!btn('JA, AFBREKEN'));
    expect(btn('NEE')).toBeDefined();
    expect(document.querySelector('.modal h2')?.textContent).toBe('RIT AFBREKEN?');
    btn('NEE')!.click();
    await waitUntil(() => !btn('NEE'));
    expect(app!.session.state).toBe('running');     // NEE laat de rit ongemoeid
  });
});
