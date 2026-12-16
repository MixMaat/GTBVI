// Logboek in het geheugen (laatste N regels). Gebruikt om afwijkingen door te geven: "Kopieer logboek".
// Bevat alleen technische meldingen van de app; geen persoonsgegevens (naam, gewicht) worden gelogd.
export type LogLevel = 'info' | 'warn' | 'error';

export interface LogLine { readonly t: string; readonly level: LogLevel; readonly msg: string }

export class LogBuffer {
  private lines: LogLine[] = [];
  constructor(private readonly max = 300, private readonly now: () => Date = () => new Date()) {}

  push(level: LogLevel, msg: string): void {
    const t = this.now().toISOString().slice(11, 19);
    this.lines.push({ t, level, msg });
    if (this.lines.length > this.max) this.lines.splice(0, this.lines.length - this.max);
  }

  /** De laatste n regels (standaard 10). */
  tail(n = 10): LogLine[] { return this.lines.slice(-n); }

  get size(): number { return this.lines.length; }

  /** Tekst voor kopiëren en doorsturen. */
  text(): string {
    const head = `GTB VI v2 logboek – ${new Date(this.now()).toISOString()}`;
    return [head, ...this.lines.map((l) => `${l.t} [${l.level}] ${l.msg}`)].join('\n');
  }

  clear(): void { this.lines = []; }
}
