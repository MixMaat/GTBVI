import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createApp, type App } from '../../src/app';
import { SimulatorAdapter } from '../../src/services/device/adapters/simulator';
import { ManualClock } from '../../src/core/clock';
import type { GameModule } from '../../src/types/game';

const demo: GameModule = {
  meta: { id: 'demo', title: 'Demo', icon: 'x', description: 'x', category: 'training', order: 1, kind: 'offline', requires: { control: 'erg' } },
  create(ctx) {
    let lease: ReturnType<typeof ctx.device.requestControl> = null;
    return {
      prepare() {}, start() { lease = ctx.device.requestControl('erg'); lease?.setTargetPower(150); },
      update() { lease?.touch(); }, render() {}, hud: () => ({ fields: [{ key: 'power', value: ctx.device.snapshot().power, unit: 'W' }] }),
      pause() {}, resume() {},
      stop: () => ({ gameId: 'demo', startedAt: 0, durationS: 1, metrics: [] }),
      dispose() { lease?.release(); },
    };
  },
};

describe('app-shell', () => {
  let app: App;
  let clock: ManualClock;
  let adapter: SimulatorAdapter;

  beforeEach(async () => {
    document.body.innerHTML = '';
    const root = document.createElement('div');
    document.body.appendChild(root);
    clock = new ManualClock(0);
    adapter = new SimulatorAdapter(() => clock.now());
    await adapter.connect();
    app = createApp({ root, games: [demo], adapter, clock, loopMs: null });
  });

  afterEach(() => app.shutdown());

  it('toont het startscherm met de geregistreerde spellen', () => {
    expect(app.router.currentId).toBe('home');
    expect(document.querySelector('button[data-game-id="demo"]')?.textContent).toBe('DEMO');
  });

  it('spel starten: countdown, dan running, met trainerbesturing', async () => {
    (document.querySelector('button[data-game-id="demo"]') as HTMLButtonElement).click();
    await Promise.resolve(); await Promise.resolve();
    expect(app.session.state).toBe('countdown');
    clock.advance(6000);
    app.loopTick();
    expect(app.session.state).toBe('running');
    expect(adapter.commands.some((c) => c.type === 'erg' && c.value === 150)).toBe(true);
  });

  it('afbreekknop tijdens een lopend spel vraagt eerst om bevestiging', async () => {
    (document.querySelector('button[data-game-id="demo"]') as HTMLButtonElement).click();
    await Promise.resolve(); await Promise.resolve();
    clock.advance(6000); app.loopTick();
    const back = document.querySelector('.screen.game .abort') as HTMLButtonElement;
    back.click();
    await Promise.resolve();
    expect(document.querySelector('.modal h2')?.textContent).toBe('RIT AFBREKEN?');
    expect(app.session.state).toBe('running'); // nog niet gestopt
  });

  it('bevestigen stopt het spel, geeft de trainer vrij en keert terug naar het startscherm', async () => {
    (document.querySelector('button[data-game-id="demo"]') as HTMLButtonElement).click();
    await Promise.resolve(); await Promise.resolve();
    clock.advance(6000); app.loopTick();
    (document.querySelector('.screen.game .abort') as HTMLButtonElement).click();
    await Promise.resolve();
    // de JA-knop is de laatste knop in het modal
    const ja = [...document.querySelectorAll('.modal button')].find((b) => b.textContent === 'JA, AFBREKEN') as HTMLButtonElement;
    ja.click();
    await new Promise((r) => setTimeout(r, 0));
    expect(app.session.state).toBe('closed');
    expect(adapter.commands.at(-1)?.type).toBe('stop');
    expect(app.router.currentId).toBe('home');
  });

  it('nee in de bevestiging laat het spel gewoon doorlopen', async () => {
    (document.querySelector('button[data-game-id="demo"]') as HTMLButtonElement).click();
    await Promise.resolve(); await Promise.resolve();
    clock.advance(6000); app.loopTick();
    (document.querySelector('.screen.game .abort') as HTMLButtonElement).click();
    await Promise.resolve();
    const nee = [...document.querySelectorAll('.modal button')].find((b) => b.textContent === 'NEE') as HTMLButtonElement;
    nee.click();
    await new Promise((r) => setTimeout(r, 0));
    expect(app.session.state).toBe('running');
    expect(app.router.currentId).toBe('game:demo');
  });

  it('shutdown geeft alles vrij en laat geen modal of sessie achter', async () => {
    (document.querySelector('button[data-game-id="demo"]') as HTMLButtonElement).click();
    await Promise.resolve(); await Promise.resolve();
    clock.advance(6000); app.loopTick();
    app.shutdown();
    expect(app.session.state).toBe('closed');
    expect(document.querySelector('.modal')).toBeNull();
  });
});
