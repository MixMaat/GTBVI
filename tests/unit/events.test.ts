import { describe, it, expect, vi } from 'vitest';
import { EventBus } from '../../src/core/events';

type E = { ping: number; text: string };

describe('EventBus', () => {
  it('levert payloads aan abonnees en stopt na unsubscribe', () => {
    const bus = new EventBus<E>();
    const h = vi.fn();
    const off = bus.on('ping', h);
    bus.emit('ping', 1);
    off();
    bus.emit('ping', 2);
    expect(h).toHaveBeenCalledTimes(1);
    expect(h).toHaveBeenCalledWith(1);
  });

  it('emit levert de payload synchroon aan de abonnee', () => {
    const bus = new EventBus<E>();
    const a = vi.fn();
    bus.on('text', a);
    bus.emit('text', 'x');
    expect(a).toHaveBeenCalledWith('x');
  });

  it('emit zonder abonnees doet niets', () => {
    const bus = new EventBus<E>();
    expect(() => bus.emit('ping', 3)).not.toThrow();
  });
});
