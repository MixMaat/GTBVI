// Overlays: modaal (bevestigen), toast en tijdelijke meldingen. GEEN schermen: ze staan niet op de schermstapel.
// Modale vensters volgen een wachtrij: er is altijd maximaal één open tegelijk.

export interface ModalOptions {
  readonly title: string;
  readonly text: string;
  readonly yesLabel: string;
  readonly noLabel?: string; // weglaten = alleen OK (informatief)
}

interface PendingModal {
  readonly opts: ModalOptions;
  readonly resolve: (answer: boolean) => void;
}

export class Overlays {
  private queue: PendingModal[] = [];
  private current: PendingModal | null = null;
  private modalEl: HTMLElement | null = null;
  private toasts: HTMLElement | null = null;

  constructor(private readonly root: HTMLElement) {}

  get modalOpen(): boolean { return this.current !== null; }
  get pendingModals(): number { return this.queue.length + (this.current ? 1 : 0); }

  /** Toont een modaal venster. Resolvet met true (ja/OK) of false (nee). */
  modal(opts: ModalOptions): Promise<boolean> {
    return new Promise((resolve) => {
      this.queue.push({ opts, resolve });
      if (!this.current) this.showNext();
    });
  }

  toast(text: string, ms = 2500): void {
    if (!this.toasts) {
      this.toasts = document.createElement('div');
      this.toasts.className = 'toasts';
      this.root.appendChild(this.toasts);
    }
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = text;
    this.toasts.appendChild(el);
    setTimeout(() => el.remove(), ms);
  }

  private showNext(): void {
    const next = this.queue.shift();
    if (!next) return;
    this.current = next;
    const el = document.createElement('div');
    el.className = 'modal';
    el.setAttribute('role', 'dialog');
    const h = document.createElement('h2');
    h.textContent = next.opts.title;
    const p = document.createElement('p');
    p.textContent = next.opts.text;
    const yes = document.createElement('button');
    yes.textContent = next.opts.yesLabel;
    yes.addEventListener('click', () => this.close(true));
    el.append(h, p);
    if (next.opts.noLabel !== undefined) {
      const no = document.createElement('button');
      no.textContent = next.opts.noLabel;
      no.addEventListener('click', () => this.close(false));
      el.append(no);
    }
    el.append(yes);
    this.modalEl = el;
    this.root.appendChild(el);
  }

  private close(answer: boolean): void {
    const cur = this.current;
    if (!cur) return;
    this.modalEl?.remove();
    this.modalEl = null;
    this.current = null;
    cur.resolve(answer);
    this.showNext();
  }

  /** Sluit alles zonder antwoord te geven (bij app-afsluiting of harde reset). Alle wachtenden krijgen false. */
  closeAll(): void {
    const all = [...(this.current ? [this.current] : []), ...this.queue];
    this.queue = [];
    this.current = null;
    this.modalEl?.remove();
    this.modalEl = null;
    for (const m of all) m.resolve(false);
  }
}
