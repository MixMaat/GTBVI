// Visual prototype only: no trainer commands, scores or persisted rides.
export const vaultDifficulties = ['Makkelijk', 'Normaal', 'Moeilijk', 'Extreem'] as const;
export type VaultDifficulty = 0 | 1 | 2 | 3;
export const vaultScales = [0.7, 0.8, 0.9, 1] as const;
export const vaultSeconds = [60, 75, 90, 120] as const;
export type VaultPhase = 'intro' | 'warmup' | 'countdown' | 'vault' | 'closing' | 'exit' | 'recovery' | 'transition' | 'finished';
export const doorFrame = (opening: number): number => Math.round(Math.max(0, Math.min(100, Number.isFinite(opening) ? opening : 0)) * 16 / 100);
export class VaultPreviewModel {
  phase: VaultPhase = 'intro';
  remaining = 3;
  difficulty: VaultDifficulty = 1;
  next: VaultDifficulty = 1;
  round = 1;
  opening = 0;
  alarms = 0;
  money = 0;
  closingOpening = 0;
  select(value: VaultDifficulty): void { if (this.phase === 'recovery' || this.phase === 'intro') this.next = value; }
  private enter(phase: VaultPhase, seconds: number): void { this.phase = phase; this.remaining = seconds; }
  close(): void { if (this.phase === 'vault') { this.closingOpening = this.opening; this.next = this.difficulty; this.enter('closing', 2); } }
  stop(): void { this.enter('finished', 0); }
  advance(seconds: number): void {
    if (!Number.isFinite(seconds) || seconds < 0) return;
    while (this.phase !== 'finished' && seconds >= this.remaining) {
      seconds -= this.remaining;
      switch (this.phase) {
        case 'intro': this.enter('warmup', 30); break;
        case 'warmup': this.difficulty = this.next; this.enter('countdown', 7); break;
        case 'countdown': this.enter('vault', vaultSeconds[this.difficulty]); break;
        case 'vault': this.close(); break;
        case 'closing': this.opening = 0; this.enter('exit', 1); break;
        case 'exit': this.enter('recovery', 30); break;
        case 'recovery': this.enter('transition', 1); break;
        case 'transition': this.round++; this.difficulty = this.next; this.alarms = 0; this.opening = 0; this.enter('vault', vaultSeconds[this.difficulty]); break;
      }
    }
    if (this.phase !== 'finished') this.remaining -= seconds;
    if (this.phase === 'closing') this.opening = this.closingOpening * this.remaining / 2;
  }
}
