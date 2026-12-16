import { MOEILIJKHEID, VLUCHTEN_CONFIG, type Moeilijkheid, type VluchtenMode } from './config';

export type Rol = 'vluchter' | 'politie';
export type Hulpmiddel = 'windvoordeel' | 'rookbom' | 'sirene' | 'wegversperring';
export type Fase = 'op-de-vlucht' | 'achtervolging' | 'gepakt';
export type Gebeurtenis =
  | { kind: 'bericht'; tekst: string }
  | { kind: 'ster'; sterren: number }
  | { kind: 'hulpmiddel'; hulpmiddel: Hulpmiddel; actief: boolean }
  | { kind: 'gepakt' };

export interface Instellingen {
  readonly ftp: number;
  readonly kg: number;
  readonly mode: VluchtenMode;
  readonly moeilijkheid: Moeilijkheid;
}

export interface FietsInput {
  readonly power: number | null;
  readonly cadence: number | null;
  readonly speedKmh: number | null;
}

export interface ActiefEffect {
  readonly id: Hulpmiddel;
  resterend: number;
}

export interface VluchtenStatus {
  fase: Fase;
  elapsed: number;
  chaseElapsed: number;
  distanceM: number;
  gapM: number;
  stars: number;
  starProgress: number;
  energy: number;
  policeEnergy: number;
  playerSpeedKmh: number;
  policeSpeedKmh: number;
  power: number;
  cadence: number;
  activeEffects: ActiefEffect[];
  message: string;
  messageRemaining: number;
  smokeRemaining: number;
  roadblockRemaining: number;
  roadblockPassed: number;
  roadblockSuccess: boolean | null;
  policeNear: number;
  score: number;
  maxPower: number;
  maxStars: number;
  bustReason: string;
  storyIndex: number;
  nextChatterAt: number;
}

export interface StapResultaat {
  readonly events: readonly Gebeurtenis[];
  readonly done: boolean;
}

export function nieuweStatus(): VluchtenStatus {
  return {
    fase: 'op-de-vlucht', elapsed: 0, chaseElapsed: 0, distanceM: 0, gapM: VLUCHTEN_CONFIG.startGapM,
    stars: 0, starProgress: 0, energy: VLUCHTEN_CONFIG.energy.start, policeEnergy: 100,
    playerSpeedKmh: 0, policeSpeedKmh: 0, power: 0, cadence: 0, activeEffects: [],
    message: 'Je bent op de vlucht! De politie is nog niet onderweg.', messageRemaining: 5,
    smokeRemaining: 0, roadblockRemaining: 0, roadblockPassed: 0, roadblockSuccess: null,
    policeNear: 0, score: 0, maxPower: 0, maxStars: 0, bustReason: '', storyIndex: 0, nextChatterAt: 18,
  };
}

export function snelheidKmh(input: FietsInput, ftp: number): number {
  if (input.speedKmh !== null && Number.isFinite(input.speedKmh) && input.speedKmh > 0) return Math.min(80, input.speedKmh);
  const powerRatio = Math.max(0, (input.power ?? 0) / Math.max(1, ftp));
  const cadenceRatio = Math.min(1.2, Math.max(0, (input.cadence ?? 0) / 90));
  if (powerRatio <= 0 || cadenceRatio <= 0) return 0;
  return Math.min(65, 12 + powerRatio * 17 * cadenceRatio);
}

export function energiePerSeconde(power: number, ftp: number): number {
  const ratio = Math.max(0, power) / Math.max(1, ftp);
  const cfg = VLUCHTEN_CONFIG.energy;
  if (ratio < cfg.noGainBelowFtp) return 0;
  if (ratio < cfg.lowGainBelowFtp) return cfg.lowGainPerSecond;
  if (ratio <= cfg.highGainAboveFtp) return cfg.normalGainPerSecond;
  return cfg.highGainPerSecond;
}

export function activeerHulpmiddel(status: VluchtenStatus, hulpmiddel: Hulpmiddel): boolean {
  if (status.fase !== 'achtervolging') return false;
  if (status.activeEffects.length > 0) return false;
  const cfg = VLUCHTEN_CONFIG.powerUps[hulpmiddel];
  if (status.energy < cfg.cost) return false;
  // Eén actief hulpmiddel tegelijk. Een nieuw hulpmiddel vervangt geen lopend effect.
  if (status.activeEffects.length > 0) return false;
  status.energy = Math.max(0, status.energy - cfg.cost);
  status.activeEffects.push({ id: hulpmiddel, resterend: cfg.duration });
  if (hulpmiddel === 'rookbom') status.smokeRemaining = cfg.duration;
  if (hulpmiddel === 'wegversperring') {
    status.roadblockRemaining = cfg.duration;
    status.roadblockPassed = 0;
    status.roadblockSuccess = null;
  }
  status.message = `${naamHulpmiddel(hulpmiddel)} ingezet!`;
  status.messageRemaining = 3;
  return true;
}

export function naamHulpmiddel(id: Hulpmiddel): string {
  return ({ windvoordeel: 'WINDVOORDEEL', rookbom: 'ROOKBOM', sirene: 'SIRENE', wegversperring: 'WEGVERSPERRING' })[id];
}

function effectTijd(status: VluchtenStatus, id: Hulpmiddel): number {
  return status.activeEffects.find((e) => e.id === id)?.resterend ?? 0;
}

function startAchtervolging(status: VluchtenStatus, events: Gebeurtenis[]): void {
  status.fase = 'achtervolging';
  status.stars = 1;
  status.maxStars = 1;
  status.starProgress = 0;
  status.chaseElapsed = 0;
  status.message = 'Eenheid 12: verdachte in zicht! Achtervolging inzetten!';
  status.messageRemaining = 6;
  events.push({ kind: 'bericht', tekst: status.message }, { kind: 'ster', sterren: 1 });
}

function policeBaseDelta(stars: number, powerRatio: number, difficulty: Moeilijkheid): number {
  // Relatieve snelheid: bij zes sterren heeft de politie uiteindelijk een klein maar blijvend voordeel.
  const escalation = -4.5 + (Math.max(1, stars) - 1) * 1.2;
  const performance = Math.max(-1.2, Math.min(1.2, (powerRatio - 0.75) * 2.4));
  return escalation - performance + MOEILIJKHEID[difficulty].policeOffsetKmh;
}

function updateEnergy(status: VluchtenStatus, dt: number, ftp: number): void {
  const gain = energiePerSeconde(status.power, ftp);
  status.energy = Math.min(VLUCHTEN_CONFIG.energy.max, status.energy + gain * dt);
  // De politie-AI heeft een eigen, eenvoudige energievoorraad voor zijn hulpmiddelen.
  status.policeEnergy = Math.min(100, status.policeEnergy + 0.35 * dt);
}

function updateEffects(status: VluchtenStatus, dt: number, events: Gebeurtenis[]): void {
  for (const effect of status.activeEffects) effect.resterend = Math.max(0, effect.resterend - dt);
  const ended = status.activeEffects.filter((e) => e.resterend <= 0);
  for (const effect of ended) events.push({ kind: 'hulpmiddel', hulpmiddel: effect.id, actief: false });
  status.activeEffects = status.activeEffects.filter((e) => e.resterend > 0);
  status.smokeRemaining = effectTijd(status, 'rookbom');
  status.roadblockRemaining = effectTijd(status, 'wegversperring');
}

function policeAi(status: VluchtenStatus, dt: number, powerRatio: number, difficulty: Moeilijkheid, events: Gebeurtenis[]): number {
  const delta = policeBaseDelta(status.stars, powerRatio, difficulty);
  // AI gebruikt de sirene op vaste, voorspelbare momenten; geen willekeurige power-up-spam.
  if (status.policeEnergy >= VLUCHTEN_CONFIG.powerUps.sirene.cost && status.gapM > 25 && status.chaseElapsed > 35 && status.activeEffects.length === 0 && Math.floor(status.chaseElapsed / 42) !== Math.floor((status.chaseElapsed - dt) / 42)) {
    status.policeEnergy -= VLUCHTEN_CONFIG.powerUps.sirene.cost;
    status.activeEffects.push({ id: 'sirene', resterend: VLUCHTEN_CONFIG.powerUps.sirene.duration });
    status.message = 'De politie zet de sirenes aan en voert de druk op!';
    status.messageRemaining = 4;
    events.push({ kind: 'hulpmiddel', hulpmiddel: 'sirene', actief: true }, { kind: 'bericht', tekst: status.message });
  }
  if (status.policeEnergy >= VLUCHTEN_CONFIG.powerUps.wegversperring.cost && status.gapM > 15 && status.chaseElapsed > 55 && status.activeEffects.length === 0 && Math.floor(status.chaseElapsed / 67) !== Math.floor((status.chaseElapsed - dt) / 67)) {
    status.policeEnergy -= VLUCHTEN_CONFIG.powerUps.wegversperring.cost;
    status.activeEffects.push({ id: 'wegversperring', resterend: VLUCHTEN_CONFIG.powerUps.wegversperring.duration });
    status.roadblockRemaining = VLUCHTEN_CONFIG.powerUps.wegversperring.duration;
    status.roadblockPassed = 0;
    status.roadblockSuccess = null;
    status.message = 'Pas op! De politie zet een wegversperring op!';
    status.messageRemaining = 4;
    events.push({ kind: 'hulpmiddel', hulpmiddel: 'wegversperring', actief: true }, { kind: 'bericht', tekst: status.message });
  }
  let adjusted = delta;
  if (effectTijd(status, 'sirene') > 0) adjusted += VLUCHTEN_CONFIG.powerUps.sirene.policeSpeedOffsetKmh;
  return Math.max(0, status.playerSpeedKmh + adjusted);
}

export function stap(status: VluchtenStatus, dtInput: number, input: FietsInput, settings: Instellingen): StapResultaat {
  const dt = Math.max(0, Math.min(0.5, Number.isFinite(dtInput) ? dtInput : 0));
  const events: Gebeurtenis[] = [];
  if (status.fase === 'gepakt' || dt === 0) return { events, done: status.fase === 'gepakt' };

  status.elapsed += dt;
  status.power = Math.max(0, input.power ?? 0);
  status.cadence = Math.max(0, input.cadence ?? 0);
  status.playerSpeedKmh = snelheidKmh(input, settings.ftp);
  status.distanceM += status.playerSpeedKmh / 3.6 * dt;
  status.maxPower = Math.max(status.maxPower, status.power);
  if (status.messageRemaining > 0) status.messageRemaining = Math.max(0, status.messageRemaining - dt);

  const verhaal: ReadonlyArray<{ tijd: number; tekst: string }> = [
    { tijd: 0, tekst: 'Je hebt net in Vice City een supermarkt overvallen.' },
    { tijd: 4, tekst: 'Met een tas vol geld spring je op je fiets.' },
    { tijd: 9, tekst: 'Politiecentrale: melding overval supermarkt. Signalement bekend.' },
    { tijd: 14, tekst: 'Verdachte is op een wielrenfiets gesprongen en vertrokken in oostelijke richting.' },
    { tijd: 19, tekst: 'Eenheid 912 vertrekt naar de locatie.' },
    { tijd: 24, tekst: 'Zoek rustig je ritme. Je hebt een kleine voorsprong.' },
    { tijd: 30, tekst: 'In de verte hoor je sirenes. Ze zijn nog ver weg.' },
    { tijd: 38, tekst: 'Zoek je cadans: tussen 85 en 105 omwentelingen per minuut houd je tempo.' },
    { tijd: 52, tekst: 'De politie komt dichterbij. Houd je vermogen vast!' },
  ];
  const volgend = verhaal[status.storyIndex];
  if (volgend && status.elapsed >= volgend.tijd) {
    status.storyIndex += 1; status.message = volgend.tekst; status.messageRemaining = 6;
    events.push({ kind: 'bericht', tekst: volgend.tekst });
  }

  if (status.fase === 'op-de-vlucht') {
    if (status.elapsed >= VLUCHTEN_CONFIG.warmingUpSeconds) startAchtervolging(status, events);
    return { events, done: false };
  }

  status.chaseElapsed += dt;
  // Korte, contextgevoelige meldingen zoals in de oorspronkelijke Wanted Ride-versie.
  // Vast ritme en vaste keuzes: geen willekeurige spam en goed reproduceerbaar in tests.
  if (status.chaseElapsed >= status.nextChatterAt) {
    let tekst = 'Politiecentrale: blijf de verdachte volgen. Eenheden houden de route vrij.';
    if (status.policeNear > 0.62) tekst = 'Eenheid 912: ik zit vlak achter je! Je komt er niet zomaar vanaf.';
    else if (status.stars >= 4) tekst = 'Politiecentrale: helikopter is boven het gebied. Zoeklicht wordt ingeschakeld.';
    else if (status.cadence < 70) tekst = 'Politiecentrale: verdachte vertraagt. Eenheid 912, maak snelheid!';
    else if (status.cadence >= 85 && status.cadence <= 105) tekst = 'Je begeleider: goed ritme. Houd die cadans vast en blijf uit hun handen.';
    else if (status.power > settings.ftp * 0.9) tekst = 'Politiecentrale: verdachte levert veel vermogen. Extra eenheid wordt opgeroepen.';
    status.message = tekst;
    status.messageRemaining = 6;
    status.nextChatterAt += 24;
    events.push({ kind: 'bericht', tekst });
  }
  updateEnergy(status, dt, settings.ftp);
  const roadblockWasActive = effectTijd(status, 'wegversperring') > 0;
  if (roadblockWasActive && status.power >= settings.ftp * 0.85) status.roadblockPassed += dt;
  updateEffects(status, dt, events);

  // Sterren nemen toe op basis van verstreken tijd. Goede inspanning vertraagt de opbouw.
  const ratio = status.power / Math.max(1, settings.ftp);
  const pace = ratio >= 1 ? 0.72 : ratio >= 0.75 ? 1 : ratio < 0.5 ? 1.25 : 1.1;
  status.starProgress += dt * pace / MOEILIJKHEID[settings.moeilijkheid].starTimeFactor;
  while (status.starProgress >= VLUCHTEN_CONFIG.secondsPerStar && status.stars < VLUCHTEN_CONFIG.maxStars) {
    status.starProgress -= VLUCHTEN_CONFIG.secondsPerStar;
    status.stars += 1;
    status.maxStars = Math.max(status.maxStars, status.stars);
    const tekst = status.stars === 2 ? 'Extra politieauto sluit aan.' : status.stars === 4 ? 'Er is een helikopter onderweg.' : `Politie-inzet verhoogd naar ${status.stars} sterren.`;
    status.message = tekst;
    status.messageRemaining = 4;
    events.push({ kind: 'ster', sterren: status.stars }, { kind: 'bericht', tekst });
  }

  const playerRatio = status.power / Math.max(1, settings.ftp);
  let policeSpeed = policeAi(status, dt, playerRatio, settings.moeilijkheid, events);
  if (effectTijd(status, 'windvoordeel') > 0) policeSpeed = Math.max(0, policeSpeed - 3.5);
  if (effectTijd(status, 'rookbom') > 0) policeSpeed = Math.max(0, policeSpeed - 5);
  status.policeSpeedKmh = policeSpeed;
  status.gapM += (status.playerSpeedKmh - policeSpeed) / 3.6 * dt;
  status.gapM = Math.min(VLUCHTEN_CONFIG.maxGapM, status.gapM);
  status.policeNear = Math.max(0, Math.min(1, 1 - status.gapM / VLUCHTEN_CONFIG.maxGapM));
  status.score += dt * (2 + status.power / 25) * (1 + status.stars * 0.1);

  const roadblockExpired = roadblockWasActive && status.roadblockRemaining === 0;
  if (roadblockExpired) {
    status.roadblockSuccess = status.roadblockPassed >= 3;
    if (status.roadblockSuccess) {
      status.gapM = Math.min(VLUCHTEN_CONFIG.maxGapM, status.gapM + 12);
      status.message = 'Wegversperring gepasseerd!';
    } else {
      status.gapM = Math.max(0, status.gapM - 18);
      status.message = 'Wegversperring mislukt! De politie komt dichterbij.';
    }
    status.messageRemaining = 4;
  }

  if (status.gapM <= VLUCHTEN_CONFIG.minGapM) {
    status.fase = 'gepakt';
    status.gapM = 0;
    status.bustReason = 'De politie heeft je ingehaald.';
    status.message = 'BUSTED! Je bent aangehouden.';
    status.messageRemaining = 0;
    events.push({ kind: 'gepakt' }, { kind: 'bericht', tekst: status.message });
  }
  return { events, done: status.fase === 'gepakt' };
}

export function trainerInstelling(status: VluchtenStatus, settings: Instellingen): { mode: VluchtenMode; value: number } {
  const wind = effectTijd(status, 'windvoordeel') > 0;
  const block = effectTijd(status, 'wegversperring') > 0;
  if (settings.mode === 'erg') {
    const base = settings.ftp * VLUCHTEN_CONFIG.erg.baseTargetFtp;
    return { mode: 'erg', value: Math.max(50, Math.min(600, base * (wind ? 0.8 : 1) * (block ? VLUCHTEN_CONFIG.powerUps.wegversperring.ergMultiplier : 1))) };
  }
  const grade = VLUCHTEN_CONFIG.sim.baseGrade
    + (wind ? VLUCHTEN_CONFIG.powerUps.windvoordeel.gradeOffset : 0)
    + (block ? VLUCHTEN_CONFIG.powerUps.wegversperring.gradeOffset : 0);
  return { mode: 'sim', value: Math.max(-10, Math.min(15, grade)) };
}
