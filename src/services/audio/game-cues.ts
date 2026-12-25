// Presentation-only cues: consume each phase/result once, independently of render frequency.
export type GameCue = 'count' | 'start' | 'win' | 'draw' | 'loss' | 'ramp' | 'busted' | 'recover';
export class GameCues {
  private phase = '';
  private count = 0;
  private round = 0;
  reset(): void { this.phase = ''; this.count = 0; this.round = 0; }
  update(game: string, phase: string, count: number, result?: { n: number; winnaar: string }): GameCue[] {
    const cues: GameCue[] = [];
    if (game === 'sprint8') {
      if (phase === 'prep' && count >= 1 && count <= 3 && (this.phase !== phase || this.count !== count)) cues.push('count');
      if (phase === 'sprint' && this.phase !== phase) cues.push('start');
      if (result && result.n > this.round) {
        this.round = result.n;
        cues.push(result.winnaar === 'jij' ? 'win' : result.winnaar === 'gelijk' ? 'draw' : 'loss');
      }
    } else if (game === 'ftp-test' && phase !== this.phase) {
      if (phase === 'ramp') cues.push('ramp');
      if (phase === 'busted') cues.push('busted');
      if (phase === 'cool') cues.push('recover');
    }
    this.phase = phase; this.count = count;
    return cues;
  }
}
