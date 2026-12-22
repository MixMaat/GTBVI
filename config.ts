/** Instellingen voor Vluchten. Waarden zijn bewust centraal en eenvoudig aanpasbaar. */
export const VLUCHTEN_CONFIG = {
  warmingUpSeconds: 30,
  startGapM: 70,
  maxStars: 6,
  secondsPerStar: 75,
  maxGapM: 140,
  minGapM: 0,
  /** Politie houdt ook bij stilstand een eigen minimumsnelheid aan. */
  policeBaseSpeedKmh: 18,
  /** Extra minimumsnelheid per extra ster. */
  policeStarSpeedBonusKmh: 1.5,
  sampleIntervalSeconds: 1,
  trainerCommandIntervalSeconds: 1,
  /** Voorlopige spelbalans; later op de fietstrainer afstellen. */
  energy: {start:0,max:100},
  powerUps: {adrenaline:{cost:50,duration:15},rookbom:{cost:50,duration:15},sirene:{cost:50,duration:15},wegversperring:{cost:50,duration:15}},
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
