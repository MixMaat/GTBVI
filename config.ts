/** Instellingen voor Vluchten. Waarden zijn bewust centraal en eenvoudig aanpasbaar. */
export const VLUCHTEN_CONFIG = {
  warmingUpSeconds: 30,
  startGapM: 70,
  maxStars: 6,
  secondsPerStar: 75,
  maxGapM: 140,
  minGapM: 0,
  sampleIntervalSeconds: 1,
  trainerCommandIntervalSeconds: 0.5,
  /** Voorlopige spelbalans; later op de fietstrainer afstellen. */
  energy: {
    start: 100,
    max: 100,
    noGainBelowFtp: 0.5,
    lowGainBelowFtp: 0.75,
    highGainAboveFtp: 1.1,
    lowGainPerSecond: 0.25,
    normalGainPerSecond: 0.55,
    highGainPerSecond: 0.7,
  },
  powerUps: {
    windvoordeel: { cost: 30, duration: 8, gradeOffset: -2 },
    rookbom: { cost: 40, duration: 8, policeSpeedOffsetKmh: -5 },
    sirene: { cost: 30, duration: 8, policeSpeedOffsetKmh: 5 },
    wegversperring: { cost: 40, duration: 5, gradeOffset: 2, ergMultiplier: 1.15 },
  },
  sim: { baseGrade: 0 },
  erg: { baseTargetFtp: 0.65 },
} as const;

export type VluchtenMode = 'sim' | 'erg';
export type Moeilijkheid = 'rustig' | 'normaal' | 'uitdagend';

export const MOEILIJKHEID: Readonly<Record<Moeilijkheid, { policeOffsetKmh: number; starTimeFactor: number }>> = {
  rustig: { policeOffsetKmh: -1.2, starTimeFactor: 1.2 },
  normaal: { policeOffsetKmh: 0, starTimeFactor: 1 },
  uitdagend: { policeOffsetKmh: 1.2, starTimeFactor: 0.85 },
};
