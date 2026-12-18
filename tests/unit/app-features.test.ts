// Nieuwe schermfuncties: logboek kopiëren, ritgeschiedenis, hartslagband-knop, zoekmodus-knop.
import { describe, it, expect, afterEach } from 'vitest';
import { createApp, type App } from '../../src/app';
import { SimulatorAdapter } from '../../src/services/device/adapters/simulator';
import { FtmsAdapter } from '../../src/services/device/adapters/ftms';
import { ManualClock } from '../../src/core/clock';
import { openDb, Repo } from '../../src/services/storage/db';
import { createProfile, setActiveProfile, saveRide, type RideRecord } from '../../src/services/storage/rides';
import { freeRideModule } from '../../src/games/free-ride/game';
import { FakeTrainer } from '../ftms/fake-ble';
import type { BleLayer } from '../../src/services/device/ftms/ble';

let dbN = 0;
async function waitUntil(cond: () => boolean, timeoutMs = 2000): Promise<void> {
  const t0 = Date.now();
  while (!cond()) { if (Date.now() - t0 > timeoutMs) throw new Error('waitUntil: time-out'); await new Promise((r) => setTimeout(r, 5)); }
}
const btnByText = (part: string) => [...document.querySelectorAll('button')].find((b) => (b.textContent ?? '').includes(part)) as HTMLButtonElement | undefined;

/** Nepband voor de hartslagknop: verbindt altijd. */
const okBand: BleLayer = {
  supported: true,
  async requestDevice() {
    return {
      name: 'HRM (test)',
      gatt: {
        connected: true, async connect() {}, disconnect() {},
        async service() { return { async characteristic() { return { async startNotifications() {}, onValue() {}, async writeWithResponse() {} }; } }; },
      },
      onDisconnected() {},
    };
  },
} as unknown as BleLayer;

describe('nieuwe schermfuncties', () => {
  let app: App | null = null;
  let db: IDBDatabase | null = null;
  afterEach(() => { app?.shutdown(); db?.close(); app = null; db = null; });

  async function boot(adapter: SimulatorAdapter | FtmsAdapter, withProfile = true, hrLayer?: BleLayer) {
    document.body.innerHTML = '';
    const root = document.createElement('div'); document.body.appendChild(root);
    const clock = new ManualClock(0);
    db = await openDb(`features-${++dbN}`);
    if (withProfile) { const p = await createProfile(db, { name: 'F', kg: 75, ftp: 200 }); await setActiveProfile(db, p.id); }
    app = createApp({ root, games: [freeRideModule], adapter, clock, loopMs: null, db, hrLayer, wakeLockApi: undefined });
    await waitUntil(() => !!document.querySelector('.game-list button'));
    return { clock };
  }
  async function openSettings(): Promise<void> {
    btnByText('INSTELLINGEN')!.click();
    await waitUntil(() => !!btnByText('LOGBOEK KOPIËREN'));
  }

  it('LOGBOEK KOPIËREN zet het logboek op het klembord', async () => {
    let copied = '';
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t: string) => { copied = t; } }, configurable: true });
    const sim = new SimulatorAdapter(() => 0); await sim.connect();
    await boot(sim);
    await openSettings();
    btnByText('LOGBOEK KOPIËREN')!.click();
    await waitUntil(() => copied !== '');
    expect(copied).toContain('GTB VI v2 logboek');
  });

  it('RITGESCHIEDENIS toont opgeslagen ritten, en een rit opent met zijn gegevens', async () => {
    const sim = new SimulatorAdapter(() => 0); await sim.connect();
    await boot(sim);
    const rides = new Repo<RideRecord, string>(db!, 'rideHistory');
    const profile = (await (await import('../../src/services/storage/rides')).listProfiles(db!))[0]!;
    await saveRide(rides, {
      sessionId: 'ride-test-1', profileId: profile.id, title: 'Free Ride',
      result: { gameId: 'free-ride', startedAt: 1_700_000_000_000, durationS: 125, samples: [],
        metrics: [{ name: 'duur', value: 125, unit: 's' }, { name: 'afstand', value: 3.4, unit: 'km' }] },
      completed: true, settings: {},
    });
    btnByText('HISTORIE')!.click();
    await waitUntil(() => document.querySelectorAll('.ride-row').length > 0);
    const row = document.querySelector('.ride-row')!.textContent ?? '';
    expect(row).toContain('Free Ride');
    expect(row).toContain('afgemaakt');
    expect(row).toContain('3,4 km');
    (document.querySelector('.ride-row') as HTMLButtonElement).click();
    await waitUntil(() => !!document.querySelector('.ride-detail'));
    expect(document.querySelector('.ride-detail table')?.textContent).toContain('afstand');
  });

  it('RITGESCHIEDENIS zonder ritten: duidelijke melding', async () => {
    const sim = new SimulatorAdapter(() => 0); await sim.connect();
    await boot(sim);
    btnByText('HISTORIE')!.click();
    await waitUntil(() => !!document.querySelector('.history'));
    await waitUntil(() => (document.querySelector('.rides')?.textContent ?? '').includes('Geen ritten gevonden.'));
  });

  it('HARTSLAGBAND VERBINDEN wisselt naar VERBREKEN bij een verbonden band', async () => {
    const sim = new SimulatorAdapter(() => 0); await sim.connect();
    await boot(sim, true, okBand);
    await openSettings();
    btnByText('HARTSLAGBAND VERBINDEN')!.click();
    await waitUntil(() => !!btnByText('HARTSLAGBAND VERBREKEN'));
    expect(btnByText('HARTSLAGBAND VERBREKEN')).toBeDefined();
  });

  it('ZOEK-knop (alleen bij een FTMS-trainer) schakelt de zoekmodus om', async () => {
    const trainer = new FakeTrainer();
    const ftms = new FtmsAdapter({ ble: trainer.layer(), clock: { now: () => 0 }, log: () => {}, secureContext: true });
    await boot(ftms);
    await openSettings();
    const modeBtn = btnByText('ZOEK: ALLEEN FTMS')!;
    expect(modeBtn).toBeDefined();
    modeBtn.click();
    await waitUntil(() => ftms.discoveryMode === 'all');
    expect(btnByText('ZOEK: ALLE APPARATEN')).toBeDefined();
  });
});
