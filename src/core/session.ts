// GameSession: beheert de levenscyclus van ÉÉN spelsessie. Alleen deze klasse roept GameInstance-methoden aan.
// Veiligheid: finish() en fouten ruimen ALTIJD op (trainer vrijgeven, instantie disposen), ook als stop() faalt.
import type { ControlMode, FrameInput, GameInstance, GameModule, GameResult, HudModel, RenderContext, StopReason } from '../types/game';
import type { DeviceControl, Unsubscribe } from '../services/device/types';
import type { Clock } from './clock';

export type SessionState = 'idle' | 'preparing' | 'countdown' | 'running' | 'paused' | 'finishing' | 'closed';

export interface SessionDeps {
  readonly device: DeviceControl;
  readonly clock: Clock;
  readonly log: (level: 'info' | 'warn' | 'error', msg: string) => void;
  /** Unieke id per sessie: voorkomt dat een oude sessie de lease van een nieuwe vrijgeeft. */
  readonly sessionId: string;
}

export class GameSession {
  private state_: SessionState = 'idle';
  private module: GameModule | null = null;
  private instance: GameInstance | null = null;
  private startAt = 0;
  private lastTick = 0;
  private unsubDisconnect: Unsubscribe | null = null;
  private lastResult: GameResult | null = null;

  constructor(private readonly deps: SessionDeps) {}

  get state(): SessionState { return this.state_; }
  get gameId(): string | null { return this.module?.meta.id ?? null; }
  get result(): GameResult | null { return this.lastResult; }
  get isActive(): boolean { return this.state_ !== 'idle' && this.state_ !== 'closed'; }

  /** idle -> preparing. Maakt de instantie met een beperkte context. */
  open(module: GameModule, params: unknown): void {
    if (this.state_ !== 'idle') throw new Error(`open() kan niet in staat ${this.state_}`);
    this.module = module;
    this.lastResult = null;
    this.instance = module.create(this.buildContext(module));
    this.unsubDisconnect = this.deps.device.onDisconnect(() => this.onDeviceLost());
    this.state_ = 'preparing';
    this.guard('prepare', () => this.instance!.prepare(params));
  }

  /** preparing -> countdown. startAt is het tijdstip (ms, zelfde klok als Clock) waarop het spel start. */
  beginCountdown(startAt: number): void {
    if (this.state_ !== 'preparing') throw new Error(`beginCountdown() kan niet in staat ${this.state_}`);
    this.startAt = startAt;
    this.state_ = 'countdown';
  }

  /** Aan te roepen vanuit de render-loop. Handelt start en update af. */
  tick(): void {
    const now = this.deps.clock.now();
    if (this.state_ === 'countdown' && now >= this.startAt) {
      this.lastTick = now;
      this.guard('start', () => this.instance!.start(this.startAt));
      if (this.state_ === 'countdown') this.state_ = 'running';
    }
    if (this.state_ !== 'running') return;
    const dt = Math.min(0.5, Math.max(0, (now - this.lastTick) / 1000));
    this.lastTick = now;
    const frame: FrameInput = this.deps.device.snapshot();
    this.deps.device.touch(this.deps.sessionId);
    this.guard('update', () => this.instance!.update(dt, frame));
  }

  /** Knop van het spel (meta.controls). Alleen tijdens een actieve rit. */
  control(action: string): void {
    if (this.state_ !== 'running' && this.state_ !== 'paused') return;
    this.guard('control', () => this.instance?.handle?.(action));
  }

  pause(): void {
    if (this.state_ !== 'running') return;
    this.guard('pause', () => this.instance!.pause());
    if (this.state_ === 'running') this.state_ = 'paused';
  }

  resume(): void {
    if (this.state_ !== 'paused') return;
    this.lastTick = this.deps.clock.now();
    this.guard('resume', () => this.instance!.resume());
    if (this.state_ === 'paused') this.state_ = 'running';
  }

  render(rc: RenderContext): void {
    if (!this.instance || (this.state_ !== 'running' && this.state_ !== 'paused' && !(this.state_ === 'countdown' && this.module?.meta.id === 'vluchten'))) return;
    this.guard('render', () => this.instance!.render(rc));
  }

  hud(): HudModel | null {
    if (!this.instance || !this.isActive) return null;
    try { return this.instance.hud(); } catch (e) { this.fail(e); return null; }
  }

  /**
   * Beëindigt de sessie. Ruimt ALTIJD op, ook als stop() of dispose() een fout geeft.
   * Geeft het resultaat terug, of null bij afbreken/fout.
   */
  finish(reason: StopReason): GameResult | null {
    if (this.state_ === 'idle' || this.state_ === 'closed' || this.state_ === 'finishing') return this.lastResult;
    this.state_ = 'finishing';
    let result: GameResult | null = null;
    try {
      if (this.instance) {
        result = this.instance.stop(reason);
        if (!result && this.instance.partialResult) result = this.instance.partialResult();
      }
    } catch (e) {
      this.deps.log('error', `stop() gaf een fout: ${String(e)}`);
    } finally {
      this.cleanup(reason);
    }
    this.lastResult = result;
    return result;
  }

  /** Voor onafgemaakte sessies (app wordt verlaten, tab verborgen). Synchroon, zonder vertrouwen op stop(). */
  abandon(): void {
    if (!this.isActive) return;
    this.cleanup('unfinished');
  }

  private onDeviceLost(): void {
    this.deps.log('warn', 'trainer verbinding verloren');
    if (this.state_ === 'running') this.pause();
  }

  private cleanup(reason: StopReason): void {
    try { this.deps.device.releaseOwner(this.deps.sessionId, reason); }
    catch (e) { this.deps.log('error', `lease vrijgeven mislukte: ${String(e)}`); }
    this.unsubDisconnect?.();
    this.unsubDisconnect = null;
    try { this.instance?.dispose(); }
    catch (e) { this.deps.log('error', `dispose() gaf een fout: ${String(e)}`); }
    this.instance = null;
    this.module = null;
    this.state_ = 'closed';
  }

  /** Voert een lifecycle-aanroep uit. Een fout beëindigt de sessie veilig met reden 'error'. */
  private guard(step: string, fn: () => void): void {
    try { fn(); }
    catch (e) {
      this.deps.log('error', `spel-fout in ${step}: ${String(e)}`);
      this.fail(e);
    }
  }

  private fail(e: unknown): void {
    if (!this.isActive) return;
    this.deps.log('error', `sessie beëindigd door fout: ${String(e)}`);
    this.finish('error');
  }

  private buildContext(module: GameModule) {
    const id = this.deps.sessionId;
    const requires = module.meta.requires.control;
    return {
      gameId: module.meta.id,
      clock: this.deps.clock,
      device: {
        snapshot: () => this.deps.device.snapshot(),
        requestControl: (mode: ControlMode) => {
          if (requires === undefined) {
            this.deps.log('warn', `spel "${module.meta.id}" vroeg trainerbesturing zonder requires.control`);
            return null;
          }
          return this.deps.device.requestControl(id, mode);
        },
      },
      log: this.deps.log,
    };
  }
}
