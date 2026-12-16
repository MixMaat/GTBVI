// B3: duidelijke, onderscheiden meldingen per oorzaak (HTTP, geen Web Bluetooth, toestemming, geen trainer, geen FTMS).
import { describe, it, expect } from 'vitest';
import { FtmsAdapter, BT_MELDING } from '../../src/services/device/adapters/ftms';
import { FakeTrainer } from './fake-ble';
import { FakeTimers } from './timers';

function adapterFor(trainer: FakeTrainer, opts: { secureContext?: boolean; supported?: boolean } = {}) {
  const timers = new FakeTimers();
  const base = trainer.layer();
  const ble = { ...base, supported: opts.supported ?? true };
  return new FtmsAdapter({ ble, clock: { now: () => timers.now() }, log: () => {}, timers, secureContext: opts.secureContext ?? true });
}

describe('B3 – meldingen per oorzaak', () => {
  it('onveilige context (http op het lokale netwerk): HTTPS-melding, niet de Web Bluetooth-melding', async () => {
    const a = adapterFor(new FakeTrainer(), { secureContext: false });
    await expect(a.connect()).rejects.toThrow(BT_MELDING.http);
    expect(BT_MELDING.http).toContain('HTTPS');
    expect(a.state).toBe('error');
  });

  it('geen Web Bluetooth-ondersteuning (bv. Firefox of Safari): duidelijke browser-melding', async () => {
    const a = adapterFor(new FakeTrainer(), { supported: false });
    await expect(a.connect()).rejects.toThrow(BT_MELDING.geenWebBluetooth);
  });

  it('toestemming geweigerd (NotAllowedError): toestemmings-melding, met uitleg hoe op te lossen', async () => {
    const a = adapterFor(new FakeTrainer({ requestDeviceMode: 'denied' }));
    await expect(a.connect()).rejects.toThrow(BT_MELDING.geenToestemming);
    expect(BT_MELDING.geenToestemming).toContain('Chrome');
  });

  it('gebruiker annuleert de kiezer (AbortError): "geen trainer gekozen"', async () => {
    const a = adapterFor(new FakeTrainer({ requestDeviceMode: 'cancel' }));
    await expect(a.connect()).rejects.toThrow(BT_MELDING.geenTrainerGekozen);
    expect(a.state).toBe('disconnected');
  });

  it('niets gevonden (NotFoundError): "geen FTMS-trainer gevonden of gekozen" met hulp', async () => {
    const a = adapterFor(new FakeTrainer({ requestDeviceMode: 'notfound' }));
    await expect(a.connect()).rejects.toThrow(BT_MELDING.geenTrainerGevonden);
  });

  it('trainer zonder FTMS-service: duidelijke melding, geen algemene time-out', async () => {
    const a = adapterFor(new FakeTrainer({ hasFtmsService: false }));
    const p = a.connect();
    const check = expect(p).rejects.toThrow(BT_MELDING.geenFtms);
    await check;
  });

  it('de meldingen zijn onderling verschillend (de gebruiker kan de oorzaak herkennen)', () => {
    const all = Object.values(BT_MELDING);
    expect(new Set(all).size).toBe(all.length);
  });

  it('een veilige context en een ondersteunde browser: geen fout bij de eerste stap', async () => {
    const a = adapterFor(new FakeTrainer(), { secureContext: true });
    const timers = new FakeTimers();
    void timers;
    const p = a.connect();
    await Promise.resolve();
    // de kiezer is geopend (geen HTTP- of browsermelding)
    expect(a.state === 'scanning' || a.state === 'connecting' || a.state === 'connected').toBe(true);
    p.catch(() => {});
  });
});
