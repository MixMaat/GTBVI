// Device Manager: het ENIGE onderdeel dat met de trainer praat. Spellen krijgen alleen
// een DeviceControl-interface en een lease. Veiligheid zit hier, niet in de spellen.
import type { ControlLeaseHandle, ControlMode, FrameInput } from '../../types/game';
import type { Clock } from '../../core/clock';
import type { DeviceControl, Unsubscribe } from './types';
import type { AdapterError, ConnectionState, RawSensors, TrainerAdapter } from './adapters/adapter';

export const LIMITS = { maxPowerW: 1500, minPowerW: 0, maxGradePct: 20, minGradePct: -20 } as const;

export interface ManagerOptions {
  readonly adapter: TrainerAdapter;
  readonly clock: Clock;
  readonly log: (level: 'info' | 'warn' | 'error', msg: string) => void;
  /** Hoe oud een sensormeting mag zijn voordat hij ongeldig (null) wordt. */
  readonly staleMs?: number;
  /** Een lease zonder touch() langer dan dit wordt automatisch vrijgegeven. */
  readonly watchdogMs?: number;
  /** Timer-injectie: in tests vervangbaar. */
  readonly timers?: { setInterval(fn: () => void, ms: number): unknown; clearInterval(id: unknown): void };
}

interface Lease {
  readonly owner: string;
  readonly mode: ControlMode;
  lastTouch: number;
  released: boolean;
  faulted: boolean;
}

export class DeviceManager implements DeviceControl {
  private sensors: RawSensors | null = null;
  private connState: ConnectionState;
  private leases = new Map<string, Lease>();
  private disconnectListeners = new Set<() => void>();
  private stateListeners = new Set<(s: ConnectionState) => void>();
  private unsubs: Unsubscribe[] = [];
  private watchdogId: unknown = null;
  private readonly staleMs: number;
  private readonly watchdogMs: number;
  private disposed = false;
  private hrSource: { value(now: number): number | null } | null = null;
  private lossNotified = false;

  constructor(private readonly opts: ManagerOptions) {
    this.connState = opts.adapter.state;   // ook als de adapter al verbonden was voordat de manager bestond
    this.staleMs = opts.staleMs ?? 2000;
    this.watchdogMs = opts.watchdogMs ?? 3000;
    this.unsubs.push(opts.adapter.onSensors((s) => { this.sensors = s; }));
    this.unsubs.push(opts.adapter.onConnection((s) => this.onAdapterState(s)));
    this.unsubs.push(opts.adapter.onError((e) => this.onAdapterError(e)));
    const t = opts.timers ?? { setInterval: (fn, ms) => setInterval(fn, ms), clearInterval: (id) => clearInterval(id as number) };
    this.watchdogId = t.setInterval(() => this.checkWatchdog(), 500);
    this.timers = t;
  }

  private readonly timers: { setInterval(fn: () => void, ms: number): unknown; clearInterval(id: unknown): void };

  get connection(): ConnectionState { return this.connState; }

  async connect(): Promise<void> {
    if (this.disposed) throw new Error('DeviceManager is opgeruimd');
    await this.opts.adapter.connect();
  }

  /** Verbreekt de verbinding. Eerst alle leases veilig vrijgeven. */
  async disconnect(): Promise<void> {
    this.releaseAll('disconnect');
    await this.opts.adapter.disconnect();
  }

  /** Koppelt een hartslagbron (hartslagband). Zonder bron komt de hartslag uit de trainer, zoals voorheen. */
  attachHeartRate(source: { value(now: number): number | null }): void {
    this.hrSource = source;
  }

  snapshot(): FrameInput {
    const s = this.sensors;
    const now = this.opts.clock.now();
    const fresh = s !== null && now - s.at <= this.staleMs && this.connState === 'connected';
    if (!fresh) return { power: null, cadence: null, speed: null };
    // hartslag: eerst de losse band (als die een verse meting heeft), anders die van de trainer
    const hr = this.hrSource?.value(now) ?? s.heartRate;
    // hartslag alleen als die er is (zo blijft de vorm van de snapshot gelijk voor spellen zonder hartslag)
    return hr === null || hr === undefined
      ? { power: s.power, cadence: s.cadence, speed: s.speed }
      : { power: s.power, cadence: s.cadence, speed: s.speed, heartRate: hr };
  }

  onDisconnect(listener: () => void): Unsubscribe {
    this.disconnectListeners.add(listener);
    return () => { this.disconnectListeners.delete(listener); };
  }

  onState(listener: (s: ConnectionState) => void): Unsubscribe {
    this.stateListeners.add(listener);
    return () => { this.stateListeners.delete(listener); };
  }

  requestControl(owner: string, mode: ControlMode): ControlLeaseHandle | null {
    if (this.disposed || this.connState !== 'connected') return null;
    const existing = [...this.leases.values()].find((l) => !l.released);
    if (existing && existing.owner !== owner) return null;      // bezet door een ander spel
    const lease: Lease = { owner, mode, lastTouch: this.opts.clock.now(), released: false, faulted: false };
    this.leases.set(owner, lease);
    return this.handleFor(lease);
  }

  releaseOwner(owner: string, reason: string): void {
    const lease = this.leases.get(owner);
    if (!lease || lease.released) return;
    this.doRelease(lease, reason);
  }

  touch(owner: string): void {
    const lease = this.leases.get(owner);
    if (lease && !lease.released) lease.lastTouch = this.opts.clock.now();
  }

  /** Veilige stop van alles. Wordt gebruikt bij afsluiten, verbindingsverlies en app-verlaten. */
  releaseAll(reason: string): void {
    for (const lease of this.leases.values()) {
      if (!lease.released) this.doRelease(lease, reason);
    }
    this.leases.clear();
  }

  /** Voor de app-shell: tab verborgen of pagina verlaten. Geeft de trainer vrij, verbreekt de verbinding niet. */
  abandonAll(): void { this.releaseAll('unfinished'); }

  dispose(): void {
    if (this.disposed) return;
    this.releaseAll('dispose');
    this.disposed = true;
    if (this.watchdogId !== null) this.timers.clearInterval(this.watchdogId);
    this.watchdogId = null;
    for (const u of this.unsubs) u();
    this.unsubs = [];
  }

  private handleFor(lease: Lease): ControlLeaseHandle {
    const self = this;
    return {
      setTargetPower(watts: number) {
        if (lease.released) throw new Error('lease is al vrijgegeven');
        const w = Math.min(LIMITS.maxPowerW, Math.max(LIMITS.minPowerW, Math.round(watts)));
        try { self.opts.adapter.setTargetPower(w); }
        catch (e) {
          self.opts.log('error', `vermogensdoel mislukt: ${String(e)}`);
          lease.faulted = true;
          self.doRelease(lease, 'error');
        }
      },
      setSimulation(gradePercent: number) {
        if (lease.released) throw new Error('lease is al vrijgegeven');
        const g = Math.min(LIMITS.maxGradePct, Math.max(LIMITS.minGradePct, gradePercent));
        try { self.opts.adapter.setSimulation(g); }
        catch (e) {
          self.opts.log('error', `simulatie mislukt: ${String(e)}`);
          lease.faulted = true;
          self.doRelease(lease, 'error');
        }
      },
      touch() { if (!lease.released) lease.lastTouch = self.opts.clock.now(); },
      release() { self.releaseOwner(lease.owner, 'user'); },
      get active() { return !lease.released; },
    };
  }

  private doRelease(lease: Lease, reason: string): void {
    lease.released = true;
    this.leases.delete(lease.owner);
    try { this.opts.adapter.safeStop(); }
    catch (e) { this.opts.log('error', `safeStop mislukte: ${String(e)}`); }
    this.opts.log(reason === 'error' ? 'warn' : 'info', `trainer vrijgegeven (${reason}) door ${lease.owner}`);
  }

  private checkWatchdog(): void {
    const now = this.opts.clock.now();
    for (const lease of [...this.leases.values()]) {
      if (!lease.released && now - lease.lastTouch > this.watchdogMs) {
        this.doRelease(lease, 'watchdog');
      }
    }
  }

  /** Elke veiligheidsfout van de trainer: alle leases vrij, want de trainer kan niet meer betrouwbaar worden aangestuurd. */
  private onAdapterError(e: AdapterError): void {
    this.opts.log('error', `trainerfout (${e.kind}): ${e.message}`);
    this.releaseAll('error');
    // Een verloren trainer (ook als de adapter nu herverbindt) moet het lopende spel laten pauzeren.
    if (e.kind === 'lost') this.notifyLoss();
  }

  /** Meldt het verlies één keer per verbinding (niet dubbel via fout én verbindingsstand). */
  private notifyLoss(): void {
    if (this.lossNotified) return;
    this.lossNotified = true;
    for (const l of this.disconnectListeners) l();
  }

  private onAdapterState(s: ConnectionState): void {
    this.connState = s;
    for (const l of this.stateListeners) l(s);
    if (s === 'connected') this.lossNotified = false;
    if (s === 'disconnected' || s === 'error') {
      this.releaseAll('disconnect');
      this.notifyLoss();
    }
  }
}
