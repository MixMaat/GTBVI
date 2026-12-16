// FTMS-adapter: echte trainer (Wahoo KICKR CORE 2, Zwift Ride, en andere FTMS-trainers).
// Praat alleen via de BleLayer-interface. Commando's gaan in een wachtrij: één tegelijk, met
// antwoord-controle en time-outs. Bij fouten meldt de adapter dat (onError), zodat de Device Manager
// de trainer veilig vrijgeeft.
import { FTMS, OP, RESULT, cpRequestControl, cpStartOrResume, cpStop, cpSetTargetPower, cpSetSimulation,
  parseIndoorBikeData, parseCpResponse, FrameError } from '../ftms/codec';
import { isUserCancel, type BleCharacteristic, type BleDevice, type BleGatt, type BleLayer } from '../ftms/ble';
import type { AdapterError, ConnectionState, RawSensors, TrainerAdapter } from './adapter';
import type { Clock } from '../../../core/clock';

export interface FtmsTimers {
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(id: unknown): void;
}

export interface FtmsOptions {
  readonly ble: BleLayer;
  readonly clock: Clock;
  readonly log: (level: 'info' | 'warn' | 'error', msg: string) => void;
  readonly timeouts?: { connectMs?: number; commandMs?: number; controlMs?: number };
  readonly reconnect?: { attempts?: number; baseMs?: number };
  /** Na zoveel opeenvolgende time-outs geldt de verbinding als verloren. */
  readonly maxConsecutiveTimeouts?: number;
  readonly timers?: FtmsTimers;
  /** Veilige context (HTTPS of localhost). Standaard: afgeleid van de browser. Alleen voor tests overschrijven. */
  readonly secureContext?: boolean;
}

/** Duidelijke, Nederlandse meldingen per oorzaak (B3). Elke oorzaak heeft een eigen tekst. */
export const BT_MELDING = {
  http: 'Deze pagina is niet via HTTPS geopend. Bluetooth werkt alleen via een beveiligde verbinding: open de app via https://… (niet http://).',
  geenWebBluetooth: 'Deze browser ondersteunt Web Bluetooth niet. Gebruik Google Chrome op Android of desktop. (Safari/iPhone en Firefox werken niet.)',
  geenToestemming: 'Bluetooth-toestemming is geweigerd. Sta in Chrome Bluetooth en "Apparaten in de buurt" toe voor deze site, en probeer opnieuw.',
  geenTrainerGekozen: 'Geen trainer gekozen.',
  geenTrainerGevonden: 'Geen FTMS-trainer gevonden of gekozen. Zet de trainer aan, zorg dat hij niet bij een andere app (Zwift, Wahoo) verbonden is, en probeer opnieuw.',
  geenFtms: 'Deze trainer heeft geen FTMS-service. Controleer of het een FTMS-trainer is (KICKR CORE 2, Zwift Ride) en dat de trainer bereikbaar is.',
} as const;

/** Herkent de fout "toestemming geweigerd" van Web Bluetooth. */
function isPermissionDenied(e: unknown): boolean {
  return (e as { name?: string } | null)?.name === 'NotAllowedError';
}

interface Pending {
  readonly opcode: number;
  readonly key: string | undefined;
  bytes: Uint8Array;
  readonly timeoutMs: number;
  waiters: Array<{ resolve: () => void; reject: (e: Error) => void }>;
  timer: unknown;
}

const defaultTimers: FtmsTimers = {
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (id) => clearTimeout(id as ReturnType<typeof setTimeout>),
};

export class FtmsAdapter implements TrainerAdapter {
  readonly kind = 'ftms' as const;
  private st: ConnectionState = 'disconnected';
  private device: BleDevice | null = null;
  private cp: BleCharacteristic | null = null;
  private controlGranted = false;
  private started = false;
  private userDisconnect = false;
  private discovery: 'ftms' | 'all' = 'ftms';
  private gen = 0;                     // verhoogd bij elke nieuwe verbinding; oude async-resultaten worden genegeerd
  private queue: Pending[] = [];
  private inFlight: Pending | null = null;
  private consecutiveTimeouts = 0;
  private reconnectTimer: unknown = null;
  private readonly t: FtmsTimers;
  private readonly connectMs: number;
  private readonly commandMs: number;
  private readonly controlMs: number;
  private readonly attempts: number;
  private readonly baseMs: number;
  private readonly maxTimeouts: number;

  private sensorL = new Set<(s: RawSensors) => void>();
  private connL = new Set<(s: ConnectionState) => void>();
  private errL = new Set<(e: AdapterError) => void>();

  constructor(private readonly opts: FtmsOptions) {
    this.t = opts.timers ?? defaultTimers;
    this.connectMs = opts.timeouts?.connectMs ?? 8000;
    this.commandMs = opts.timeouts?.commandMs ?? 2500;
    this.controlMs = opts.timeouts?.controlMs ?? 3000;
    this.attempts = opts.reconnect?.attempts ?? 3;
    this.baseMs = opts.reconnect?.baseMs ?? 500;
    this.maxTimeouts = opts.maxConsecutiveTimeouts ?? 3;
  }

  get state(): ConnectionState { return this.st; }

  /** 'ftms' (standaard): alleen trainers die FTMS adverteren. 'all': alle apparaten (terugval voor Zwift Ride). */
  setDiscovery(mode: 'ftms' | 'all'): void { this.discovery = mode; }
  get discoveryMode(): 'ftms' | 'all' { return this.discovery; }

  /** Heeft de trainer besturing (ERG/SIM) toegestaan? Sensoren werken ook zonder. */
  get controlAvailable(): boolean { return this.controlGranted; }

  onSensors(l: (s: RawSensors) => void): () => void { this.sensorL.add(l); return () => this.sensorL.delete(l); }
  onConnection(l: (s: ConnectionState) => void): () => void { this.connL.add(l); return () => this.connL.delete(l); }
  onError(l: (e: AdapterError) => void): () => void { this.errL.add(l); return () => this.errL.delete(l); }

  // ---------------- verbinden ----------------

  async connect(): Promise<void> {
    if (this.st === 'connected' || this.st === 'connecting' || this.st === 'scanning' || this.st === 'reconnecting') return;
    // Volgorde van controles: eerst de veilige context (vaakste oorzaak op het lokale netwerk), dan de browser.
    if (!(this.opts.secureContext ?? (globalThis.isSecureContext !== false))) {
      this.setState('error');
      throw new Error(BT_MELDING.http);
    }
    if (!this.opts.ble.supported) {
      this.setState('error');
      throw new Error(BT_MELDING.geenWebBluetooth);
    }
    this.userDisconnect = false;
    this.setState('scanning');
    let device: BleDevice;
    try {
      device = await this.opts.ble.requestDevice(FTMS.service, { acceptAll: this.discovery === 'all' });
    } catch (e) {
      this.setState('disconnected');
      if (isPermissionDenied(e)) throw new Error(BT_MELDING.geenToestemming);
      if (isUserCancel(e)) {
        // Chrome geeft "NotFoundError" zowel bij annuleren als wanneer er niets gevonden is; dat is niet te onderscheiden.
        const name = (e as { name?: string }).name;
        throw new Error(name === 'NotFoundError' ? BT_MELDING.geenTrainerGevonden : BT_MELDING.geenTrainerGekozen);
      }
      throw new Error('Bluetooth-kiezer kon niet openen: ' + String(e));
    }
    this.device = device;
    this.gen += 1;
    const myGen = this.gen;
    device.onDisconnected(() => this.onGattLost(myGen));
    try {
      await this.establish(myGen);
    } catch (e) {
      this.teardown();
      this.setState('error');
      this.emitError({ kind: 'connect', message: String(e) });
      throw e;
    }
  }

  /** Verbreekt de verbinding op verzoek van de gebruiker. Stopt eerst de trainer. Geen herverbinding. */
  async disconnect(): Promise<void> {
    this.userDisconnect = true;
    this.cancelReconnect();
    if (this.cp) {
      this.safeStop();
      await this.waitIdle(this.commandMs);
    }
    this.teardown();
    this.setState('disconnected');
  }

  /** Eén verbindingspoging: GATT, service, IBD-notificaties, Control Point, control aanvragen. */
  private async establish(myGen: number): Promise<void> {
    const dev = this.device!;
    this.setState('connecting');
    await this.withTimeout(dev.gatt.connect(), this.connectMs, 'verbinden');
    this.assertCurrent(myGen);
    let svc: Awaited<ReturnType<BleGatt['service']>>;
    try {
      svc = await this.withTimeout(dev.gatt.service(FTMS.service), this.connectMs, 'FTMS-service');
    } catch (e) {
      // Geen FTMS-service: duidelijke melding, geen algemene time-out
      if (e instanceof Error && e.message.startsWith('time-out')) throw e;
      throw new Error(BT_MELDING.geenFtms);
    }
    this.assertCurrent(myGen);
    const ibd = await this.withTimeout(svc.characteristic(FTMS.indoorBikeData), this.connectMs, 'Indoor Bike Data');
    ibd.onValue((dv) => this.onIbd(dv));
    await this.withTimeout(ibd.startNotifications(), this.connectMs, 'IBD-notificaties');
    this.assertCurrent(myGen);

    // Control Point is optioneel: zonder hebben we alleen sensoren (dan geen ERG/SIM).
    let cp: BleCharacteristic | null = null;
    try {
      cp = await this.withTimeout(svc.characteristic(FTMS.controlPoint), this.connectMs, 'Control Point');
      cp.onValue((dv) => this.onCp(dv));
      await this.withTimeout(cp.startNotifications(), this.connectMs, 'Control Point-notificaties');
    } catch (e) {
      this.opts.log('warn', `geen besturing beschikbaar: ${String(e)}`);
      cp = null;
    }
    this.assertCurrent(myGen);
    this.cp = cp;
    if (cp) {
      // Zonder toestemming om te besturen werkt ERG/SIM niet. Dat is een verbindingsfout.
      await this.enqueue(cpRequestControl(), OP.requestControl, undefined, this.controlMs, false);
      this.controlGranted = true;
    }
    this.assertCurrent(myGen);
    this.setState('connected');
    this.opts.log('info', `trainer verbonden (${dev.name ?? 'onbekend'}), besturing ${this.controlGranted ? 'ja' : 'nee'}`);
  }

  // ---------------- verbindingsverlies en opnieuw verbinden ----------------

  private onGattLost(myGen: number): void {
    if (myGen !== this.gen) return;            // oude verbinding, negeren
    this.handleLost('verbinding verloren');
  }

  private handleLost(reason: string): void {
    // Idempotent: een verlies-melding kan meerdere keren binnenkomen (bv. na een time-out-teardown).
    if (this.st === 'reconnecting') return;
    if (this.userDisconnect) { this.setState('disconnected'); return; }
    this.controlGranted = false;
    this.started = false;
    this.failQueue(new Error(reason));
    this.cp = null;
    this.emitError({ kind: 'lost', message: reason });
    this.scheduleReconnect(1);
  }

  private scheduleReconnect(attempt: number): void {
    if (this.userDisconnect) return;
    if (attempt > this.attempts) {
      this.setState('disconnected');
      this.opts.log('error', 'opnieuw verbinden niet gelukt');
      return;
    }
    this.setState('reconnecting');
    const delay = this.baseMs * 2 ** (attempt - 1);
    this.reconnectTimer = this.t.setTimeout(() => {
      this.reconnectTimer = null;
      if (this.userDisconnect || !this.device) return;
      this.gen += 1;
      const myGen = this.gen;
      this.establish(myGen)
        .then(() => { /* verbonden */ })
        .catch((e) => {
          this.teardown();
          this.opts.log('warn', `herverbinden poging ${attempt} mislukt: ${String(e)}`);
          this.scheduleReconnect(attempt + 1);
        });
    }, delay);
  }

  private cancelReconnect(): void {
    if (this.reconnectTimer !== null) { this.t.clearTimeout(this.reconnectTimer); this.reconnectTimer = null; }
  }

  // ---------------- sensoren ----------------

  private onIbd(dv: DataView): void {
    let s;
    try { s = parseIndoorBikeData(dv); }
    catch (e) { if (e instanceof FrameError) return; throw e; }
    // onlogische waarden negeren (sensorruis), niet doorgeven als geldige meting
    if (s.powerW !== null && (s.powerW < -500 || s.powerW > 3000)) return;
    if (s.speedKmh !== null && (s.speedKmh < 0 || s.speedKmh > 150)) return;
    const sample: RawSensors = {
      power: s.powerW, cadence: s.cadenceRpm, speed: s.speedKmh, heartRate: s.heartRateBpm,
      at: this.opts.clock.now(),
    };
    for (const l of this.sensorL) l(sample);
  }

  // ---------------- trainerbesturing ----------------

  setTargetPower(watts: number): void {
    this.assertReady();
    if (!Number.isFinite(watts)) throw new RangeError('vermogen is geen getal');
    this.ensureStarted();
    this.enqueue(cpSetTargetPower(watts), OP.setTargetPower, 'erg', this.commandMs, false).catch(() => { /* fout gaat via onError */ });
  }

  setSimulation(gradePercent: number): void {
    this.assertReady();
    if (!Number.isFinite(gradePercent)) throw new RangeError('helling is geen getal');
    this.ensureStarted();
    this.enqueue(cpSetSimulation(gradePercent), OP.setIndoorBikeSimulation, 'sim', this.commandMs, false).catch(() => { /* via onError */ });
  }

  /**
   * Veilige stand: stop de trainer. Mag NOOIT gooien. Verwijdert wachtende ERG/SIM-opdrachten,
   * zodat een latere opdracht de stop niet inhaalt, en zet de stop vooraan.
   */
  safeStop(): void {
    try {
      this.started = false;
      if (!this.cp) return;
      const stale = this.queue.splice(0);
      for (const p of stale) for (const w of p.waiters) w.reject(new Error('vervangen door stop'));
      this.enqueueFront(cpStop(), OP.stopOrPause, this.commandMs);
    } catch (e) {
      this.opts.log('error', `safeStop mislukte: ${String(e)}`);
    }
  }

  private ensureStarted(): void {
    if (!this.started) {
      this.started = true;
      this.enqueue(cpStartOrResume(), OP.startOrResume, undefined, this.commandMs, false).catch(() => { /* via onError */ });
    }
  }

  private assertReady(): void {
    if (this.st !== 'connected') throw new Error('trainer niet verbonden');
    if (!this.controlGranted) throw new Error('geen trainerbesturing (ERG/SIM niet beschikbaar)');
  }

  // ---------------- wachtrij voor Control Point-opdrachten ----------------

  private enqueue(bytes: Uint8Array, opcode: number, key: string | undefined, timeoutMs: number, front: boolean): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      if (!this.cp) { reject(new Error('geen control point')); return; }
      if (key !== undefined) {
        const same = this.queue.find((q) => q.key === key);
        if (same) {                          // ERG/SIM: alleen de laatste waarde telt
          same.bytes = bytes;
          same.waiters.push({ resolve, reject });
          return;
        }
      }
      const p: Pending = { opcode, key, bytes, timeoutMs, waiters: [{ resolve, reject }], timer: null };
      if (front) this.queue.unshift(p); else this.queue.push(p);
      this.pump();
    });
  }

  private enqueueFront(bytes: Uint8Array, opcode: number, timeoutMs: number): void {
    this.enqueue(bytes, opcode, undefined, timeoutMs, true).catch(() => { /* stop-fout: via onError */ });
  }

  private pump(): void {
    if (this.inFlight || this.queue.length === 0 || !this.cp) return;
    const p = this.queue.shift()!;
    this.inFlight = p;
    p.timer = this.t.setTimeout(() => this.onTimeout(p), p.timeoutMs);
    this.cp.writeWithResponse(p.bytes).catch((e: unknown) => this.failPending(p, new Error('schrijven mislukt: ' + String(e)), 'command'));
  }

  private onCp(dv: DataView): void {
    const r = parseCpResponse(dv);
    if (!r) return;
    const p = this.inFlight;
    if (!p || r.requestOpcode !== p.opcode) return;   // laat of ongevraagd antwoord
    this.t.clearTimeout(p.timer);
    this.inFlight = null;
    this.consecutiveTimeouts = 0;
    if (r.result === RESULT.success) {
      for (const w of p.waiters) w.resolve();
      this.pump();
      return;
    }
    if (r.result === RESULT.controlNotPermitted) this.controlGranted = false;
    const err = new Error(`trainer weigerde opdracht 0x${p.opcode.toString(16)} (resultaat 0x${r.result.toString(16)})`);
    for (const w of p.waiters) w.reject(err);
    this.emitError({ kind: 'refused', message: err.message });
    this.pump();
  }

  private onTimeout(p: Pending): void {
    if (this.inFlight !== p) return;
    this.inFlight = null;
    this.consecutiveTimeouts += 1;
    const err = new Error(`geen antwoord van trainer op opdracht 0x${p.opcode.toString(16)}`);
    for (const w of p.waiters) w.reject(err);
    this.emitError({ kind: 'timeout', message: err.message });
    if (this.consecutiveTimeouts >= this.maxTimeouts) {
      this.opts.log('error', 'te veel time-outs: verbinding als verloren behandeld');
      this.teardown();
      this.handleLost('te veel time-outs');
      return;
    }
    this.pump();
  }

  private failPending(p: Pending, err: Error, kind: AdapterError['kind']): void {
    this.t.clearTimeout(p.timer);
    if (this.inFlight === p) this.inFlight = null;
    for (const w of p.waiters) w.reject(err);
    this.emitError({ kind, message: err.message });
    this.pump();
  }

  private failQueue(err: Error): void {
    if (this.inFlight) { this.t.clearTimeout(this.inFlight.timer); for (const w of this.inFlight.waiters) w.reject(err); this.inFlight = null; }
    for (const p of this.queue.splice(0)) for (const w of p.waiters) w.reject(err);
  }

  private async waitIdle(ms: number): Promise<void> {
    const until = this.opts.clock.now() + ms;
    while ((this.inFlight || this.queue.length) && this.opts.clock.now() < until) {
      await new Promise((r) => this.t.setTimeout(r as () => void, 25));
    }
  }

  // ---------------- hulp ----------------

  private teardown(): void {
    this.failQueue(new Error('verbinding gesloten'));
    this.started = false;
    this.controlGranted = false;
    this.cp = null;
    try { this.device?.gatt.disconnect(); } catch { /* al weg */ }
  }

  private assertCurrent(myGen: number): void {
    if (myGen !== this.gen || this.userDisconnect) throw new Error('verbindingspoging afgebroken');
  }

  private withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const id = this.t.setTimeout(() => reject(new Error(`time-out bij ${label}`)), ms);
      p.then((v) => { this.t.clearTimeout(id); resolve(v); },
             (e) => { this.t.clearTimeout(id); reject(e); });
    });
  }

  private setState(s: ConnectionState): void {
    if (this.st === s) return;
    this.st = s;
    for (const l of this.connL) l(s);
  }

  private emitError(e: AdapterError): void {
    for (const l of this.errL) l(e);
  }
}

export { RESULT };
