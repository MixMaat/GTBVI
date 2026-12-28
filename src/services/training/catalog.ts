import type { Training } from './model';

export type TrainingMode = 'erg' | 'sim' | 'mixed';
export type TrainingIntensity = 'low' | 'medium' | 'high' | 'unknown';
export function trainingSummary(t: Training) {
  const seconds = t.segments.reduce((sum, s) => sum + s.seconds, 0);
  const mode: TrainingMode = t.segments.every(s => s.mode === 'erg') ? 'erg' : t.segments.every(s => s.mode === 'sim') ? 'sim' : 'mixed';
  // Only for pure ERG: planned time-weighted average, not measured effort or TSS.
  const average = mode === 'erg' && seconds > 0 ? t.segments.reduce((sum, s) => sum + s.seconds * s.target, 0) / seconds : null;
  const intensity: TrainingIntensity = average === null ? 'unknown' : average < 65 ? 'low' : average < 85 ? 'medium' : 'high';
  return { seconds, mode, average, intensity };
}
export interface TrainingFilter {
  query: string; mode: string; duration: string; intensity: string; sort: string; direction: string;
}
export function trainingCatalog<T extends {training: Training}>(entries: readonly T[], f: TrainingFilter): T[] {
  return entries.filter(({training}) => {
    const s = trainingSummary(training);
    const duration = s.seconds < 1800 ? 'short' : s.seconds < 3600 ? 'medium' : s.seconds <= 5400 ? 'long' : 'extra';
    return training.name.toLocaleLowerCase('nl').includes(f.query.trim().toLocaleLowerCase('nl'))
      && (f.mode === 'all' || f.mode === s.mode) && (f.duration === 'all' || f.duration === duration)
      && (f.intensity === 'all' || f.intensity === s.intensity);
  }).sort((a,b) => {
    const x = trainingSummary(a.training), y = trainingSummary(b.training);
    const name = a.training.name.localeCompare(b.training.name, 'nl');
    // Unknown intensity always last, even when descending.
    if (f.sort === 'intensity' && (x.average === null || y.average === null)) {
      if (x.average !== y.average) return x.average === null ? 1 : -1;
    }
    const cmp = f.sort === 'duration' ? x.seconds-y.seconds : f.sort === 'intensity' ? (x.average ?? 0)-(y.average ?? 0) : name;
    return (cmp || name) * (f.direction === 'desc' ? -1 : 1);
  });
}
