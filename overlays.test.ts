import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Overlays } from '../../src/core/overlays';

describe('Overlays – modale vensters en toasts', () => {
  let root: HTMLElement;
  let overlays: Overlays;

  beforeEach(() => {
    document.body.innerHTML = '';
    root = document.createElement('div');
    document.body.appendChild(root);
    overlays = new Overlays(root);
  });

  it('modal met ja resolvet true en verwijdert het venster', async () => {
    const p = overlays.modal({ title: 'SPEL STOPPEN?', text: 'Zeker?', yesLabel: 'JA', noLabel: 'NEE' });
    expect(root.querySelector('.modal')).not.toBeNull();
    (root.querySelector('.modal button:last-of-type') as HTMLButtonElement).click();
    expect(await p).toBe(true);
    expect(root.querySelector('.modal')).toBeNull();
  });

  it('modal met nee resolvet false', async () => {
    const p = overlays.modal({ title: 't', text: 'x', yesLabel: 'JA', noLabel: 'NEE' });
    const no = [...root.querySelectorAll('.modal button')].find((b) => b.textContent === 'NEE') as HTMLButtonElement;
    no.click();
    expect(await p).toBe(false);
  });

  it('er is maximaal één modal tegelijk; de rest wacht in de wachtrij', async () => {
    const a = overlays.modal({ title: 'A', text: '', yesLabel: 'OK' });
    const b = overlays.modal({ title: 'B', text: '', yesLabel: 'OK' });
    expect(overlays.pendingModals).toBe(2);
    expect(root.querySelectorAll('.modal').length).toBe(1);
    (root.querySelector('.modal button') as HTMLButtonElement).click();
    expect(await a).toBe(true);
    expect(root.querySelector('.modal h2')?.textContent).toBe('B');
    (root.querySelector('.modal button') as HTMLButtonElement).click();
    expect(await b).toBe(true);
    expect(overlays.pendingModals).toBe(0);
  });

  it('closeAll geeft alle wachtende vensters false (geen hangende promises)', async () => {
    const a = overlays.modal({ title: 'A', text: '', yesLabel: 'OK' });
    const b = overlays.modal({ title: 'B', text: '', yesLabel: 'OK' });
    overlays.closeAll();
    expect(await a).toBe(false);
    expect(await b).toBe(false);
    expect(root.querySelector('.modal')).toBeNull();
    expect(overlays.modalOpen).toBe(false);
  });

  it('toast verdwijnt na de opgegeven tijd', () => {
    vi.useFakeTimers();
    overlays.toast('Hallo', 1000);
    expect(root.querySelector('.toast')?.textContent).toBe('Hallo');
    vi.advanceTimersByTime(1001);
    expect(root.querySelector('.toast')).toBeNull();
    vi.useRealTimers();
  });
});
