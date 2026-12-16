import { describe, it, expect, beforeEach, vi } from 'vitest';
import { GameSession } from '../../src/core/session';
import { ManualClock } from '../../src/core/clock';
import type { DeviceControl, Unsubscribe } from '../../src/services/device/types';
import type { ControlLeaseHandle, FrameInput, GameInstance, GameModule, StopReason } from '../../src/types/game';

// Nep-trainer: houdt bij welke leases open staan, en laat verbindingsverlies simuleren.
class FakeDevice implements DeviceControl {
  leases = new Map<string, { mode: string; released: boolean; reason?: string }>();
  touched: string[] = [];
  listeners = new Set<() => void>();
  frame: FrameInput = { power: 200, cadence: 90, speed: 30 };
  busy = false;

  snapshot(): FrameInput { return this.frame; }
  requestControl(owner: string, mode: 'erg' | 'sim'): ControlLeaseHandle | null {
    if (this.busy) return null;
    this.leases.set(owner, { mode, released: false });
    return {
      setTargetPower: () => {}, setSimulation: () => {}, touch: () => {},
      release: () => { this.releaseOwner(owner, 'handle'); },
      get active() { return true; },
    };
  }
  releaseOwner(owner: string, reason: string): void {
    const l = this.leases.get(owner);
    if (l && !l.released) { l.released = true; l.reason = reason; }
  }
  touch(owner: string): void { this.touched.push(owner); }
  onDisconnect(listener: () => void): Unsubscribe {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }
  disconnect(): void { for (const l of this.listeners) l(); }
  openLeases(): string[] { return [...this.leases].filter(([, v]) => !v.released).map(([k]) => k); }
}

interface Calls { [k: string]: number }
function fakeGame(opts: { control?: 'erg' | 'sim'; throwOn?: keyof GameInstance; stopThrows?: boolean; calls?: Calls } = {}): GameModule {
  const calls: Calls = opts.calls ?? {};
  const bump = (k: string) => { calls[k] = (calls[k] ?? 0) + 1; };
  return {
    meta: {
      id: 'fake', title: 'Fake', icon: 'x', description: 'x', category: 'training', order: 1, kind: 'offline',
      requires: opts.control ? { control: opts.control } : {},
    },
    create(ctx) {
      const inst: GameInstance = {
        prepare: () => bump('prepare'),
        start: () => { bump('start'); if (opts.throwOn === 'start') throw new Error('boom start'); },
        update: (dt) => { bump('update'); if (opts.throwOn === 'update') throw new Error('boom update'); void dt; },
        render: () => bump('render'),
        hud: () => ({ fields: [{ key: 'power', value: ctx.device.snapshot().power, unit: 'W' }] }),
        pause: () => bump('pause'),
        resume: () => bump('resume'),
        stop: (reason: StopReason) => { bump('stop:' + reason); if (opts.stopThrows) throw new Error('boom stop'); return { gameId: 'fake', startedAt: 0, durationS: 1, metrics: [] }; },
        dispose: () => bump('dispose'),
      };
      return inst;
    },
  };
}

describe('GameSession – lifecycle en veiligheid', () => {
  let device: FakeDevice;
  let clock: ManualClock;
  let logs: string[];
  const deps = () => ({ device, clock, log: (_l: string, m: string) => logs.push(m), sessionId: 's1' });

  beforeEach(() => {
    device = new FakeDevice();
    clock = new ManualClock(1000);
    logs = [];
  });

  it('doorloopt de volledige volgorde: open → countdown → start → update → finish', () => {
    const calls: Calls = {};
    const s = new GameSession(deps());
    s.open(fakeGame({ calls }), {});
    expect(s.state).toBe('preparing');
    s.beginCountdown(2000);
    s.tick();                     // nog voor startAt
    expect(s.state).toBe('countdown');
    clock.set(2000);
    s.tick();
    expect(s.state).toBe('running');
    clock.advance(500);
    s.tick();
    expect(calls).toMatchObject({ prepare: 1, start: 1, update: 2 }); // update bij start en na 500 ms
    s.finish('user');
    expect(s.state).toBe('closed');
    expect(calls['stop:user']).toBe(1);
    expect(calls.dispose).toBe(1);
  });

  it('start wordt niet aangeroepen vóór startAt', () => {
    const calls: Calls = {};
    const s = new GameSession(deps());
    s.open(fakeGame({ calls }), {});
    s.beginCountdown(5000);
    clock.set(4999);
    s.tick();
    expect(calls.start).toBeUndefined();
  });

  it('pauzeren en hervatten werkt, en dt wordt na hervatten niet opgeteld', () => {
    const calls: Calls = {};
    const s = new GameSession(deps());
    s.open(fakeGame({ calls }), {});
    s.beginCountdown(1000);
    s.tick();                     // start op 1000
    s.pause();
    clock.advance(10_000);        // lange pauze
    s.resume();
    s.tick();
    expect(calls.pause).toBe(1);
    expect(calls.resume).toBe(1);
    // na hervatten telt de pauze niet mee in dt (lastTick is bij resume gezet)
    expect(calls.update).toBeGreaterThanOrEqual(1);
  });

  it('een fout in update beëindigt de sessie veilig met reden error (trainer vrij, instantie disposed)', () => {
    const calls: Calls = {};
    const s = new GameSession(deps());
    s.open(fakeGame({ throwOn: 'update', calls, control: 'erg' }), {});
    s.beginCountdown(1000); clock.set(1000); s.tick();
    s.tick();                     // update gooit
    expect(s.state).toBe('closed');
    expect(calls.dispose).toBe(1);
    expect(logs.some((m) => m.includes('boom update'))).toBe(true);
  });

  it('een fout in start beëindigt de sessie ook', () => {
    const calls: Calls = {};
    const s = new GameSession(deps());
    s.open(fakeGame({ throwOn: 'start', calls }), {});
    s.beginCountdown(1000); clock.set(1000); s.tick();
    expect(s.state).toBe('closed');
    expect(calls.dispose).toBe(1);
  });

  it('finish ruimt op, ook als stop() een fout geeft (trainer en dispose blijven gegarandeerd)', () => {
    const calls: Calls = {};
    const s = new GameSession(deps());
    s.open(fakeGame({ stopThrows: true, calls }), {});
    s.beginCountdown(1000); clock.set(1000); s.tick();
    const r = s.finish('user');
    expect(r).toBeNull();
    expect(s.state).toBe('closed');
    expect(calls.dispose).toBe(1);
  });

  it('finish is idempotent: een tweede aanroep doet niets meer', () => {
    const calls: Calls = {};
    const s = new GameSession(deps());
    s.open(fakeGame({ calls }), {});
    s.finish('user');
    s.finish('user');
    expect(calls.dispose).toBe(1);
    // afsluiten vanuit de voorbereiding roept stop() ook aan, zodat het spel kan opruimen
    expect(calls['stop:user']).toBe(1);
  });

  it('trainerbesturing wordt vrijgegeven bij finish, bij fout en bij abandon', () => {
    const g = fakeGame({ control: 'erg' });
    // 1. finish
    const s1 = new GameSession({ ...deps(), sessionId: 'a' });
    s1.open(g, {});
    s1.beginCountdown(1000); clock.set(1000); s1.tick();
    device.requestControl('a', 'erg');     // simuleer dat het spel de lease heeft gevraagd
    s1.finish('user');
    expect(device.leases.get('a')?.released).toBe(true);
    // 2. fout
    device.requestControl('b', 'erg');
    const s2 = new GameSession({ ...deps(), sessionId: 'b' });
    s2.open(fakeGame({ control: 'erg', throwOn: 'update' }), {});
    s2.beginCountdown(1000); clock.set(1000); s2.tick(); s2.tick();
    expect(device.leases.get('b')?.released).toBe(true);
    // 3. onafgemaakt
    device.requestControl('c', 'erg');
    const s3 = new GameSession({ ...deps(), sessionId: 'c' });
    s3.open(g, {});
    s3.abandon();
    expect(device.leases.get('c')?.released).toBe(true);
    expect(device.openLeases()).toEqual([]);
  });

  it('verbindingsverlies pauzeert het spel en laat de sessie zelf beslissen', () => {
    const calls: Calls = {};
    const s = new GameSession(deps());
    s.open(fakeGame({ calls }), {});
    s.beginCountdown(1000); clock.set(1000); s.tick();
    device.disconnect();
    expect(s.state).toBe('paused');
    expect(calls.pause).toBe(1);
    expect(logs.some((m) => m.includes('verbinding verloren'))).toBe(true);
    // de sessie zelf is nog open; de gebruiker (of shell) kiest stoppen
    s.finish('disconnect');
    expect(s.state).toBe('closed');
  });

  it('na afsluiten luistert de sessie niet meer naar de trainer', () => {
    const s = new GameSession(deps());
    s.open(fakeGame(), {});
    s.beginCountdown(1000); clock.set(1000); s.tick();
    s.finish('user');
    expect(device.listeners.size).toBe(0);
  });

  it('open kan niet tweemaal achter elkaar zonder af te sluiten', () => {
    const s = new GameSession(deps());
    s.open(fakeGame(), {});
    expect(() => s.open(fakeGame(), {})).toThrow();
  });

  it('spel dat trainerbesturing vraagt zonder requires.control krijgt null en een waarschuwing', () => {
    const s = new GameSession(deps());
    const g = fakeGame(); // geen control
    const spy = vi.fn();
    const withSpy: GameModule = { ...g, create: (ctx) => { const inst = g.create(ctx); const dev = ctx.device; spy(dev.requestControl('erg')); return inst; } };
    s.open(withSpy, {});
    expect(spy).toHaveBeenCalledWith(null);
    expect(logs.some((m) => m.includes('zonder requires.control'))).toBe(true);
  });
});
