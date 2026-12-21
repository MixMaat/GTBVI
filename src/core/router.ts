// Schermstapel. Hoofdnavigatie (root) kan niet worden "gepopt". pop() wordt door de terugknop
// én de ← Terug-knop gebruikt: precies één scherm terug, nooit naar het hoofdmenu tenzij dat de stap is.

export interface Screen<P = unknown> {
  readonly id: string;
  /** Bouwt het DOM-element. Wordt eenmaal per push aangemaakt. */
  mount(params: P, host: HTMLElement): HTMLElement;
  onEnter?(params: P): void;
  onPause?(): void;
  onResume?(): void;
  /** Wordt bij pop/replace aangeroepen. Hier alles opruimen (timers, listeners). */
  onLeave?(): void;
  /** Mag het scherm verlaten worden? (bv. "spel stoppen?" bevestigen). */
  canLeave?(): boolean | Promise<boolean>;
}

interface Entry {
  readonly screen: Screen<unknown>;
  readonly el: HTMLElement;
  readonly params: unknown;
}

export class Router {
  private stack: Entry[] = [];
  private busy = false;

  constructor(private readonly host: HTMLElement) {}

  get depth(): number { return this.stack.length; }
  get currentId(): string | null { return this.stack.at(-1)?.screen.id ?? null; }
  ids(): string[] { return this.stack.map((e) => e.screen.id); }

  /** Zet het root-scherm. Wist de stapel. Verlaat eerst het huidige scherm. */
  async setRoot<P>(screen: Screen<P>, params: P): Promise<void> {
    while (this.stack.length > 0) this.removeTop();
    this.push(screen, params);
  }

  push<P>(screen: Screen<P>, params: P): void {
    if (this.busy) throw new Error('Router is bezig met een overgang');
    const top = this.stack.at(-1);
    if (top) { top.screen.onPause?.(); top.el.hidden = true; }
    const el = screen.mount(params, this.host);
    el.dataset.screen = screen.id;
    this.host.appendChild(el);
    this.stack.push({ screen: screen as Screen<unknown>, el, params });
    screen.onEnter?.(params);
  }

  /** Probeert één scherm terug te gaan. Geeft false als dat niet mag (root, of canLeave weigert). */
  async pop(): Promise<boolean> {
    if (this.busy || this.stack.length <= 1) return false;
    const top = this.stack.at(-1)!;
    this.busy = true;
    try {
      const allowed = (await top.screen.canLeave?.()) ?? true;
      if (!allowed || this.stack.at(-1) !== top) return false;
      this.removeTop();
      const below = this.stack.at(-1);
      if (below) { below.el.hidden = false; below.screen.onResume?.(); }
      return true;
    } finally { this.busy = false; }
  }

  /** Vervangt het bovenste scherm (zonder dat het vorige scherm weer zichtbaar wordt). */
  replace<P>(screen: Screen<P>, params: P): void {
    if (this.busy) throw new Error('Router is bezig met een overgang');
    if (this.stack.length === 0) { this.push(screen, params); return; }
    this.removeTop();
    this.push(screen, params);
  }

  /** Verwijdert het bovenste scherm uit de stapel en de DOM, zonder canLeave (interne opruiming). */
  private removeTop(): void {
    const top = this.stack.pop();
    if (!top) return;
    try { top.screen.onLeave?.(); } finally { top.el.remove(); }
  }
}
