// Visual prototype only: no trainer commands, scores or persisted rides.
export const vaultDifficulties = ['Makkelijk', 'Normaal', 'Moeilijk', 'Extreem'] as const;
export type VaultDifficulty = 0 | 1 | 2 | 3;
export const vaultSeconds = [60, 75, 90, 120] as const;
export type VaultPhase = 'intro' | 'warmup' | 'vault' | 'recovery' | 'transition' | 'finished';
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
  select(value: VaultDifficulty): void { if (this.phase === 'recovery' || this.phase === 'intro') this.next = value; }
  private enter(phase: VaultPhase, seconds: number): void { this.phase = phase; this.remaining = seconds; }
  close(): void { if (this.phase === 'vault') { this.opening = 0; this.next = this.difficulty; this.enter('recovery', 30); } }
  stop(): void { this.enter('finished', 0); }
  advance(seconds: number): void {
    if (!Number.isFinite(seconds) || seconds < 0) return;
    while (this.phase !== 'finished' && seconds >= this.remaining) {
      seconds -= this.remaining;
      switch (this.phase) {
        case 'intro': this.enter('warmup', 30); break;
        case 'warmup': this.difficulty = this.next; this.enter('vault', vaultSeconds[this.difficulty]); break;
        case 'vault': this.close(); break;
        case 'recovery': this.enter('transition', 3); break;
        case 'transition': this.round++; this.difficulty = this.next; this.alarms = 0; this.opening = 0; this.enter('vault', vaultSeconds[this.difficulty]); break;
      }
    }
    if (this.phase !== 'finished') this.remaining -= seconds;
  }
}
