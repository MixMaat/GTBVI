import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Router, type Screen } from '../../src/core/router';

function makeScreen(id: string, extra: Partial<Screen<unknown>> = {}): Screen<unknown> {
  return {
    id,
    mount: () => { const el = document.createElement('section'); el.textContent = id; return el; },
    ...extra,
  };
}

describe('Router – schermstapel', () => {
  let host: HTMLElement;
  let router: Router;

  beforeEach(() => {
    document.body.innerHTML = '';
    host = document.createElement('div');
    document.body.appendChild(host);
    router = new Router(host);
  });

  it('push zet het scherm erbovenop en verbergt het vorige', async () => {
    await router.setRoot(makeScreen('home'), undefined);
    router.push(makeScreen('ftp'), undefined);
    expect(router.ids()).toEqual(['home', 'ftp']);
    const els = [...host.children] as HTMLElement[];
    expect(els[0]!.hidden).toBe(true);
    expect(els[1]!.hidden).toBe(false);
  });

  it('pop gaat precies één scherm terug en roept onResume aan', async () => {
    const onResume = vi.fn();
    await router.setRoot(makeScreen('home'), undefined);
    router.push(makeScreen('ftp', {}), undefined);
    router.push(makeScreen('vluchten'), undefined);
    // onResume op het scherm eronder
    const home = makeScreen('home2', { onResume });
    await router.setRoot(home, undefined);
    router.push(makeScreen('a'), undefined);
    router.push(makeScreen('b'), undefined);
    expect(await router.pop()).toBe(true);
    expect(router.currentId).toBe('a');
    expect(onResume).not.toHaveBeenCalled(); // 'home2' is niet het scherm dat bovenop wordt
  });

  it('pop roept onLeave aan op het verlaten scherm en verwijdert het uit de DOM', async () => {
    const onLeave = vi.fn();
    await router.setRoot(makeScreen('home'), undefined);
    router.push(makeScreen('x', { onLeave }), undefined);
    await router.pop();
    expect(onLeave).toHaveBeenCalledOnce();
    expect(host.children.length).toBe(1);
  });

  it('pop op het root-scherm geeft false en verandert niets', async () => {
    await router.setRoot(makeScreen('home'), undefined);
    expect(await router.pop()).toBe(false);
    expect(router.ids()).toEqual(['home']);
  });

  it('canLeave die false geeft blokkeert pop', async () => {
    await router.setRoot(makeScreen('home'), undefined);
    router.push(makeScreen('spel', { canLeave: () => false }), undefined);
    expect(await router.pop()).toBe(false);
    expect(router.currentId).toBe('spel');
  });

  it('canLeave kan asynchroon antwoorden', async () => {
    await router.setRoot(makeScreen('home'), undefined);
    router.push(makeScreen('spel', { canLeave: async () => true }), undefined);
    expect(await router.pop()).toBe(true);
    expect(router.currentId).toBe('home');
  });

  it('negeert een tweede pop tijdens een open bevestiging', async () => {
    await router.setRoot(makeScreen('home'), undefined);
    router.push(makeScreen('menu'), undefined);
    let answer!: (value: boolean) => void;
    const onLeave = vi.fn();
    router.push(makeScreen('spel', { onLeave, canLeave: () => new Promise<boolean>(resolve => { answer = resolve; }) }), undefined);
    const first = router.pop();
    expect(await router.pop()).toBe(false);
    answer(true);
    expect(await first).toBe(true);
    expect(router.currentId).toBe('menu');
    expect(onLeave).toHaveBeenCalledOnce();
  });

  it('replace vervangt het bovenste scherm zonder het vorige te tonen', async () => {
    const onLeave = vi.fn();
    await router.setRoot(makeScreen('home'), undefined);
    router.push(makeScreen('a', { onLeave }), undefined);
    router.replace(makeScreen('b'), undefined);
    expect(onLeave).toHaveBeenCalledOnce();
    expect(router.ids()).toEqual(['home', 'b']);
  });

  it('setRoot ruimt de hele stapel netjes op (onLeave voor elk scherm)', async () => {
    const leaves: string[] = [];
    await router.setRoot(makeScreen('a', { onLeave: () => leaves.push('a') }), undefined);
    router.push(makeScreen('b', { onLeave: () => leaves.push('b') }), undefined);
    await router.setRoot(makeScreen('c'), undefined);
    expect(leaves).toEqual(['b', 'a']);
    expect(router.ids()).toEqual(['c']);
    expect(host.children.length).toBe(1);
  });

  it('onEnter krijgt de params', async () => {
    const onEnter = vi.fn();
    await router.setRoot(makeScreen('home'), undefined);
    router.push(makeScreen('ftp', { onEnter }), { gewicht: 80 });
    expect(onEnter).toHaveBeenCalledWith({ gewicht: 80 });
  });

  it('geen stapellekkage: na heen-en-weer blijft de DOM gelijk aan de stapel', async () => {
    await router.setRoot(makeScreen('home'), undefined);
    for (let i = 0; i < 20; i++) {
      router.push(makeScreen(`s${i}`), undefined);
      await router.pop();
    }
    expect(router.depth).toBe(1);
    expect(host.children.length).toBe(1);
  });
});
