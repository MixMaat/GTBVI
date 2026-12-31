import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { App } from '../../src/app';
import { Overlays } from '../../src/core/overlays';
import { attachDownloadCenter } from '../../src/ui/download-center';

const key = 'gtb-fullscreen-choice-v1';
const request = vi.fn(async () => {});
const original = Object.getOwnPropertyDescriptor(document.documentElement, 'requestFullscreen');
const enabled = Object.getOwnPropertyDescriptor(document, 'fullscreenEnabled');
function mount(active = false) {
  const root = document.createElement('div');
  const screen = document.createElement('section');
  screen.dataset.screen = 'home';
  root.append(screen);
  document.body.append(root);
  const overlays = new Overlays(root);
  const session = { isActive: active };
  const app = { router: { currentId: 'home' }, session, overlays } as unknown as App;
  return { app, root, session, overlays };
}
function click(root: HTMLElement, label: string) {
  const b = [...root.querySelectorAll<HTMLButtonElement>('.modal button')].find(x => x.textContent === label);
  expect(b).toBeDefined();
  b!.click();
}
describe('fullscreen via centraal downloadbeheer', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    localStorage.removeItem(key);
    sessionStorage.removeItem(key);
    request.mockClear();
    Object.defineProperty(document.documentElement, 'requestFullscreen', { configurable: true, value: request });
    Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: true });
  });
  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    if (original) Object.defineProperty(document.documentElement, 'requestFullscreen', original);
    else Reflect.deleteProperty(document.documentElement, 'requestFullscreen');
    if (enabled) Object.defineProperty(document, 'fullscreenEnabled', enabled);
    else Reflect.deleteProperty(document, 'fullscreenEnabled');
    localStorage.removeItem(key);
    sessionStorage.removeItem(key);
    document.body.replaceChildren();
  });
  it('vraagt toestemming, activeert fullscreen alleen bij ja en onthoudt de keuze', async () => {
    const { app, root } = mount();
    attachDownloadCenter(app);
    expect(root.querySelector('.modal')?.textContent).toContain('Wil je overschakelen naar volledig scherm?');
    expect(request).not.toHaveBeenCalled();
    click(root, 'JA, FULLSCREEN');
    await vi.advanceTimersByTimeAsync(0);
    expect(request).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(key)).toBe('done');
    expect(root.querySelector('.modal')).toBeNull();
    const reopened = mount();
    attachDownloadCenter(reopened.app);
    await vi.advanceTimersByTimeAsync(4000);
    expect(reopened.root.querySelector('.modal')).toBeNull();
    expect(request).toHaveBeenCalledTimes(1);
  });
  it('wacht op einde sessie en andere modal; nee activeert geen fullscreen', async () => {
    const { app, root, session, overlays } = mount(true);
    attachDownloadCenter(app);
    await vi.advanceTimersByTimeAsync(2000);
    expect(root.querySelector('.modal')).toBeNull();
    const existing = overlays.modal({ title: 'Andere melding', text: '', yesLabel: 'OK' });
    session.isActive = false;
    await vi.advanceTimersByTimeAsync(2000);
    expect(overlays.pendingModals).toBe(1);
    expect(root.querySelector('.modal h2')?.textContent).toBe('Andere melding');
    click(root, 'OK');
    await existing;
    await vi.advanceTimersByTimeAsync(2000);
    expect(root.querySelectorAll('.modal')).toHaveLength(1);
    click(root, 'NEE, DOORGAAN');
    await vi.advanceTimersByTimeAsync(4000);
    expect(request).not.toHaveBeenCalled();
    expect(localStorage.getItem(key)).toBe('done');
    expect(root.querySelector('.modal')).toBeNull();
  });
});
