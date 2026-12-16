// Deterministische timers voor tests: taken worden uitgevoerd als de gesimuleerde tijd ze bereikt.
import type { FtmsTimers } from '../../src/services/device/adapters/ftms';

interface Task { at: number; fn: () => void; id: number; cancelled: boolean }
const flush = () => new Promise<void>((r) => setTimeout(r, 0));

export class FakeTimers implements FtmsTimers {
  private t = 0;
  private tasks: Task[] = [];
  private seq = 0;

  now(): number { return this.t; }

  setTimeout(fn: () => void, ms: number): unknown {
    const task: Task = { at: this.t + ms, fn, id: ++this.seq, cancelled: false };
    this.tasks.push(task);
    return task;
  }

  clearTimeout(handle: unknown): void {
    if (handle && typeof handle === 'object') (handle as Task).cancelled = true;
  }

  /** Laat de tijd verstrijken en voer alle taken uit die binnen dat venster vallen. */
  async advance(ms: number): Promise<void> {
    const end = this.t + ms;
    for (;;) {
      await flush();
      const next = this.tasks
        .filter((k) => !k.cancelled && k.at <= end)
        .sort((a, b) => a.at - b.at || a.id - b.id)[0];
      if (!next) break;
      this.t = next.at;
      next.cancelled = true;
      next.fn();
    }
    this.t = end;
    await flush();
  }

  /** Laat alle directe antwoorden (microtasks) doorlopen, ook als die elkaar opvolgen. */
  async settle(): Promise<void> {
    for (let i = 0; i < 20; i++) await flush();
  }

  pending(): number { return this.tasks.filter((k) => !k.cancelled).length; }
}
