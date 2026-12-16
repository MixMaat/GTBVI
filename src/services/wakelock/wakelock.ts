// Screen Wake Lock: het scherm aanhouden tijdens een rit. Is er geen Wake Lock, dan werkt de rit gewoon
// door: de app mag er nooit van afhangen. De browser geeft de lock vrij als de pagina verborgen wordt;
// daarom moet hij bij zichtbaar worden opnieuw worden aangevraagd (zie app.ts).

export type WakeResult = 'held' | 'unsupported' | 'failed';

/** Het deel van de Wake Lock-API dat we gebruiken. Injecteerbaar, zodat tests geen browser nodig hebben. */
export interface WakeLockApi {
  request(type: 'screen'): Promise<{ release(): Promise<void> | void }>;
}

export class ScreenWakeLock {
  private sentinel: { release(): Promise<void> | void } | null = null;
  private pending = false;
  private _unsupportedNotified = false;

  constructor(private readonly api: WakeLockApi | undefined) {}

  /** Is er een Wake Lock in deze browser? */
  get supported(): boolean { return this.api !== undefined; }

  get held(): boolean { return this.sentinel !== null; }

  /** Vraagt het scherm aan te houden. Faalt zacht: nooit een uitzondering. */
  async acquire(): Promise<WakeResult> {
    if (!this.api) return 'unsupported';
    if (this.sentinel || this.pending) return 'held';
    this.pending = true;
    try {
      this.sentinel = await this.api.request('screen');
      return 'held';
    } catch {
      return 'failed';           // bv. batterijbesparing, pagina niet zichtbaar, of geweigerd
    } finally {
      this.pending = false;
    }
  }

  /** Geeft de lock vrij. Mag altijd worden aangeroepen; nooit een uitzondering. */
  async release(): Promise<void> {
    const s = this.sentinel;
    this.sentinel = null;
    if (!s) return;
    try { await s.release(); } catch { /* al vrijgegeven door de browser */ }
  }

  /** Eén keer per sessie melden dat er geen Wake Lock is (voor de gebruiker). */
  takeUnsupportedNotice(): boolean {
    if (this.supported || this._unsupportedNotified) return false;
    this._unsupportedNotified = true;
    return true;
  }
}

/** De echte browser-API, of undefined als die niet bestaat. */
export function browserWakeLockApi(): WakeLockApi | undefined {
  const nav = (globalThis as { navigator?: { wakeLock?: WakeLockApi } }).navigator;
  return nav?.wakeLock;
}
