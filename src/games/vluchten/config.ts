/** Instellingen voor Vluchten. Waarden zijn bewust centraal en eenvoudig aanpasbaar. */
export const VLUCHTEN_CONFIG = {
  warmingUpSeconds: 30,
  startGapM: 70,
  maxStars: 6,
  secondsPerStar: 360,
  starFractions: [.15, .30, .45, .65, .80],
  survivalKmhPerInterval: 3,
  /** Alleen schaalreferentie voor politieafstand; de werkelijke voorsprong is niet begrensd. */
  maxGapM: 400,
  minGapM: 0,
  sampleIntervalSeconds: 1,
  trainerCommandIntervalSeconds: 1,
  /** Voorlopige spelbalans; later op de fietstrainer afstellen. */
  energy: {start:0,max:100},
  powerUps: {adrenaline:{cost:50,duration:15},rookbom:{cost:50,duration:15},sirene:{cost:50,duration:15},wegversperring:{cost:50,duration:15}},
  sim: { baseGrade: 0 },
  erg: { warmupFtp: 0.60, starTargetsFtp: [0.60, 0.70, 0.80, 0.90, 1.00, 1.10], rampFtpPerSecond: 0.01, recoveryFtp: 0.50 },
} as const;

export type VluchtenMode = 'sim' | 'erg';
export type Moeilijkheid = 'rustig' | 'normaal' | 'uitdagend';

export const MOEILIJKHEID: Readonly<Record<Moeilijkheid, { policeOffsetKmh: number; starTimeFactor: number }>> = {
  rustig: { policeOffsetKmh: -3, starTimeFactor: 4/3 },
  normaal: { policeOffsetKmh: 0, starTimeFactor: 1 },
  uitdagend: { policeOffsetKmh: 3, starTimeFactor: 2/3 },
};
