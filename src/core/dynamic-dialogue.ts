/** Presentation-only, deterministic dialogue. Time is active game seconds, not render ticks.
 * Ordinary conditions must persist briefly; phase changes and critical events can interrupt.
 * Each situation has its own rotation, so repeated visits do not repeat the same line. */
export class DynamicDialogue {
  private key = '';
  private candidate = '';
  private since = 0;
  private shown = -Infinity;
  private lastTime = -Infinity;
  private turns = new Map<string, number>();
  private text = '';
  update(time: number, key: string, lines: readonly string[], immediate = false, repeat = 12): string {
    if (!Number.isFinite(time) || !lines.length) return this.text;
    if (time < this.lastTime) { this.key = ''; this.candidate = ''; this.shown = -Infinity; this.turns.clear(); }
    this.lastTime = time;
    if (key !== this.candidate) { this.candidate = key; this.since = time; }
    const changed = key !== this.key;
    if (!this.key || (changed && (immediate || (time - this.since >= 2 && time - this.shown >= 3))) || (!changed && time - this.shown >= repeat)) {
      const turn = this.turns.get(key) ?? 0;
      this.text = lines[turn % lines.length]!;
      this.turns.set(key, turn + 1);
      this.key = key;
      this.shown = time;
    }
    return this.text;
  }
}
export function measured(value: unknown): value is number { return typeof value === 'number' && Number.isFinite(value); }
