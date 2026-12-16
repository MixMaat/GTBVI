// Hartslagband als eigen bron. Gaat via dezelfde BleLayer; de Device Manager kiest de waarde als die vers is.
import type { BleDevice, BleLayer } from '../ftms/ble';
import { HR, parseHeartRate } from './codec';
import type { Clock } from '../../../core/clock';

export type HrState = 'disconnected' | 'connecting' | 'connected' | 'error';

export interface HrOptions {
  readonly ble: BleLayer;
  readonly clock: Clock;
  readonly log: (level: 'info' | 'warn' | 'error', msg: string) => void;
  /** Hoe oud een hartslagmeting mag zijn. Daarna geldt er geen hartslag meer. */
  readonly staleMs?: number;
}

export class HeartRateSource {
  private st: HrState = 'disconnected';
  private bpm: number | null = null;
  private at = 0;
  private device: BleDevice | null = null;
  private listeners = new Set<(s: HrState) => void>();
  private readonly staleMs: number;

  constructor(private readonly opts: HrOptions) {
    this.staleMs = opts.staleMs ?? 3000;
  }

  get state(): HrState { return this.st; }

  onState(l: (s: HrState) => void): () => void { this.listeners.add(l); return () => this.listeners.delete(l); }

  /** De huidige hartslag, of null als er geen verse meting is. */
  value(now: number): number | null {
    if (this.st !== 'connected' || this.bpm === null) return null;
    return now - this.at <= this.staleMs ? this.bpm : null;
  }

  async connect(): Promise<void> {
    if (this.st === 'connected' || this.st === 'connecting') return;
    if (!this.opts.ble.supported) { this.set('error'); throw new Error('Bluetooth is niet beschikbaar in deze browser.'); }
    this.set('connecting');
    try {
      this.device = await this.opts.ble.requestDevice(HR.service);
      await this.device.gatt.connect();
      const svc = await this.device.gatt.service(HR.service);
      const ch = await svc.characteristic(HR.measurement);
      ch.onValue((dv) => {
        const v = parseHeartRate(dv);
        if (v !== null) { this.bpm = v; this.at = this.opts.clock.now(); }
      });
      await ch.startNotifications();
      this.device.onDisconnected(() => { this.bpm = null; this.set('disconnected'); this.opts.log('warn', 'hartslagband verbroken'); });
      this.set('connected');
      this.opts.log('info', `hartslagband verbonden (${this.device.name ?? 'onbekend'})`);
    } catch (e) {
      this.bpm = null;
      try { this.device?.gatt.disconnect(); } catch { /* al weg */ }
      this.set('error');
      const name = (e as { name?: string }).name;
      if (name === 'NotFoundError') throw new Error('Geen hartslagband gevonden of gekozen. Zet de band aan en draag hem.');
      if (name === 'NotAllowedError') throw new Error('Bluetooth-toestemming voor de hartslagband is geweigerd.');
      throw new Error('Hartslagband verbinden mislukt: ' + String(e));
    }
  }

  disconnect(): void {
    this.bpm = null;
    try { this.device?.gatt.disconnect(); } catch { /* al weg */ }
    this.set('disconnected');
  }

  private set(s: HrState): void {
    if (this.st === s) return;
    this.st = s;
    for (const l of this.listeners) l(s);
  }
}
