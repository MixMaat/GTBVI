import { policeArrival, policeLine, type PoliceSituation } from '../../shared/police-dialogue';
import { MOEILIJKHEID, VLUCHTEN_CONFIG, type Moeilijkheid, type VluchtenMode } from './config';

export type Rol = 'vluchter' | 'politie';
export type Hulpmiddel = 'adrenaline' | 'rookbom' | 'sirene' | 'wegversperring';
export type Fase = 'op-de-vlucht' | 'achtervolging' | 'gepakt' | 'ontsnapt';
export type Gebeurtenis =
  | { kind: 'bericht'; tekst: string }
  | { kind: 'ster'; sterren: number }
  | { kind: 'hulpmiddel'; hulpmiddel: Hulpmiddel; actief: boolean }
  | { kind: 'gepakt' };

export interface Instellingen {
  readonly ftp: number;
  readonly kg: number;
  readonly duur?: number;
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
  gear: number; cooldown: number; policeCooldown: number; filteredPower: number; gradeOffset: number;
  ergTargetFtp: number;
  powerWindow: { power: number; seconds: number }[];
  powerSum: number; cadenceSum: number; usedPowerUps: number; effectSerial: number; lastEffect: Hulpmiddel | null;
  elapsed: number;
  chaseElapsed: number;
  distanceM: number;
  gapM: number;
  stars: number;
  unitTransitions: Record<number, { at: number; from: number; to: number }>;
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
  gapTrend: -1 | 0 | 1;
  score: number;
  maxPower: number;
  maxStars: number;
  bustReason: string;
  storyIndex: number;
  nextChatterAt: number;
  chatterTurn: number;
  chatterPower: number | null;
  chatterCadence: number | null;
}

export interface StapResultaat {
  readonly events: readonly Gebeurtenis[];
  readonly done: boolean;
}

export function nieuweStatus(): VluchtenStatus {
  return {
    ergTargetFtp: VLUCHTEN_CONFIG.erg.warmupFtp, powerWindow: [], powerSum: 0, cadenceSum: 0, usedPowerUps: 0, effectSerial: 0, lastEffect: null, fase: 'op-de-vlucht', gear: 12, cooldown: 0, policeCooldown: 0, filteredPower: 0, gradeOffset: 0, elapsed: 0, chaseElapsed: 0, distanceM: 0, gapM: VLUCHTEN_CONFIG.startGapM,
    stars: 0, unitTransitions: {}, starProgress: 0, energy: VLUCHTEN_CONFIG.energy.start, policeEnergy: 100,
    playerSpeedKmh: 0, policeSpeedKmh: 0, power: 0, cadence: 0, activeEffects: [],
    message: 'Je bent op de vlucht! De politie is nog niet onderweg.', messageRemaining: 5,
    smokeRemaining: 0, roadblockRemaining: 0, roadblockPassed: 0, roadblockSuccess: null,
    policeNear: 0, gapTrend: 0, score: 0, maxPower: 0, maxStars: 0, bustReason: '', storyIndex: 0, nextChatterAt: 18, chatterTurn: 0, chatterPower: null, chatterCadence: null,
  };
}

export function snelheidKmh(input: FietsInput, ftp: number): number {
  const ratio = Math.max(0, Number.isFinite(input.power) ? input.power! : 0) / Math.max(1, Number.isFinite(ftp) ? ftp : 1);
  const cadence = input.cadence;
  const factor = cadence == null || !Number.isFinite(cadence) ? 1 : cadence < 50 ? .85 : cadence < 70 ? .90 : cadence < 85 ? .97 : 1;
  return 36 * Math.pow(ratio, .65) * factor;
}

export function energiePerSeconde(power: number, ftp: number): number {
  return Math.max(0, Number.isFinite(power) ? power : 0) / Math.max(1, Number.isFinite(ftp) ? ftp : 1);
}
const eigen = (id: Hulpmiddel) => id === 'adrenaline' || id === 'rookbom';
export function activeerHulpmiddel(s: VluchtenStatus, id: Hulpmiddel): boolean {
  const player = eigen(id);
  if (s.fase !== 'achtervolging' || s.activeEffects.some(e => eigen(e.id) === player)) return false;
  const {cost, duration} = VLUCHTEN_CONFIG.powerUps[id];
  if ((player ? s.energy : s.policeEnergy) < cost || (player ? s.cooldown : s.policeCooldown) > 0) return false;
  if (player) s.energy -= cost; else s.policeEnergy -= cost;
  s.activeEffects.push({id, resterend: duration});
  if (player) s.usedPowerUps++;
  s.effectSerial++; s.lastEffect = id;
  s.message = `${naamHulpmiddel(id)} ingezet!`; s.messageRemaining = 3;
  return true;
}

export function naamHulpmiddel(id: Hulpmiddel): string {
  return ({ adrenaline: 'ADRENALINE', rookbom: 'ROOKBOM', sirene: 'SIRENE', wegversperring: 'WEGVERSPERRING' })[id];
}

function effectTijd(status: VluchtenStatus, id: Hulpmiddel): number {
  return status.activeEffects.find((e) => e.id === id)?.resterend ?? 0;
}

function startAchtervolging(status: VluchtenStatus, events: Gebeurtenis[]): void {
  status.fase = 'achtervolging';
  status.stars = 1;
  status.unitTransitions[1] = { at: status.elapsed, from: 0, to: 1 };
  status.maxStars = 1;
  status.starProgress = 0;
  status.chaseElapsed = 0;
  status.message = policeArrival[0];
  status.messageRemaining = 6;
  events.push({ kind: 'bericht', tekst: status.message }, { kind: 'ster', sterren: 1 });
}

export function basisPolitieSnelheid(stars: number, difficulty: Moeilijkheid, duur?: number): number {
  const factor = duur === 300 ? 1.05 : duur === 900 ? .97 : duur === 1200 ? .95 : 1;
  return (21 + 3 * Math.max(1, Math.min(6, stars)) + MOEILIJKHEID[difficulty].policeOffsetKmh) * factor;
}
/** Vaste duur: zes sterren gedurende de laatste 20%; Survival: vaste tijdstappen. */
export function sterMomenten(settings: Instellingen): number[] {
  if (settings.duur && settings.duur > 0) return VLUCHTEN_CONFIG.starFractions.map(f => f * settings.duur!);
  const interval = VLUCHTEN_CONFIG.secondsPerStar * MOEILIJKHEID[settings.moeilijkheid].starTimeFactor;
  return [1,2,3,4,5].map(n => n * interval);
}
export function survivalBonus(chaseElapsed: number, settings: Instellingen): number {
  if (settings.duur && settings.duur > 0) return 0;
  const interval = VLUCHTEN_CONFIG.secondsPerStar * MOEILIJKHEID[settings.moeilijkheid].starTimeFactor;
  return Math.max(0, chaseElapsed - 5 * interval) / interval * VLUCHTEN_CONFIG.survivalKmhPerInterval;
}
function updateEffects(s: VluchtenStatus, dt: number, events: Gebeurtenis[]): void {
  s.cooldown = Math.max(0,s.cooldown-dt); s.policeCooldown = Math.max(0,s.policeCooldown-dt);
  for (const e of s.activeEffects) {
    e.resterend -= dt;
    if (e.resterend <= 0) {
      if (eigen(e.id)) s.cooldown = 10; else s.policeCooldown = 10;
      events.push({kind:'hulpmiddel', hulpmiddel:e.id, actief:false});
    }
  }
  s.activeEffects = s.activeEffects.filter(e=>e.resterend>0);
  s.smokeRemaining = effectTijd(s,'rookbom'); s.roadblockRemaining = effectTijd(s,'wegversperring');
}
export function stap(status: VluchtenStatus, dtInput: number, input: FietsInput, settings: Instellingen): StapResultaat {
  const dt = Math.max(0, Math.min(0.5, Number.isFinite(dtInput) ? dtInput : 0));
  const events: Gebeurtenis[] = [];
  if ((status.fase === 'gepakt' || status.fase === 'ontsnapt') || dt === 0) return { events, done: status.fase === 'gepakt' || status.fase === 'ontsnapt' };

  status.elapsed += dt;
  status.power = Math.max(0, Number.isFinite(input.power) ? input.power! : 0);
  status.cadence = Math.max(0, Number.isFinite(input.cadence) ? input.cadence! : 0);
  status.playerSpeedKmh = snelheidKmh(input, settings.ftp);
  status.powerSum += status.power * dt; status.cadenceSum += status.cadence * dt;
  status.powerWindow.push({power: status.power, seconds: dt});
  let windowTime = status.powerWindow.reduce((sum, e) => sum + e.seconds, 0);
  while (windowTime > 3 + 1e-9) {
    const first = status.powerWindow[0]!;
    const trim = Math.min(first.seconds, windowTime - 3);
    first.seconds -= trim; windowTime -= trim;
    if (first.seconds < 1e-9) status.powerWindow.shift();
  }
  status.filteredPower = status.powerWindow.reduce((sum,e)=>sum+e.power*e.seconds,0)/windowTime;
  status.maxPower = Math.max(status.maxPower, status.power);
  if (status.messageRemaining > 0) status.messageRemaining = Math.max(0, status.messageRemaining - dt);

  const verhaal: ReadonlyArray<{ tijd: number; tekst: string }> = [
    { tijd: 0, tekst: 'Je hebt net in Vice City een supermarkt overvallen.' },
    { tijd: 4, tekst: 'Met een tas vol geld spring je op je fiets!' },
    { tijd: 9, tekst: 'Centrale: "Melding overval supermarkt. Signalement bekend."' },
    { tijd: 14, tekst: '"Verdachte is op een wielrenfiets gesprongen en vertrokken in oostelijke richting."' },
    { tijd: 19, tekst: 'Unit 6-7: Ik ben onderweg.' },
    { tijd: 24, tekst: 'Zoek rustig je ritme. Je hebt een kleine voorsprong.' },
    { tijd: 30, tekst: 'De politie is onderweg. Houd je voorsprong in de gaten.' },
    { tijd: 38, tekst: 'Zoek je cadans: tussen 85 en 105 omwentelingen per minuut houd je tempo.' },
    { tijd: 52, tekst: 'De achtervolging is begonnen! Houd je voorsprong in de gaten!' },
  ];
  const volgend = verhaal[status.storyIndex];
  if (volgend && status.elapsed >= volgend.tijd) {
    status.storyIndex += 1; status.message = volgend.tekst; status.messageRemaining = 6;
    events.push({ kind: 'bericht', tekst: volgend.tekst });
  }

  if (status.fase === 'op-de-vlucht') {
    status.distanceM += status.playerSpeedKmh / 3.6 * dt;
    if (status.elapsed >= VLUCHTEN_CONFIG.warmingUpSeconds) startAchtervolging(status, events);
    return { events, done: false };
  }

  status.chaseElapsed += dt;
  if (!status.activeEffects.some(e=>eigen(e.id))) status.energy = Math.min(100,status.energy+dt*energiePerSeconde(status.filteredPower,settings.ftp));
  status.policeEnergy = Math.min(100, status.policeEnergy + 0.35 * dt);
  // Politie-AI gebruikt hulpmiddelen op voorspelbare intervallen. Dit voorkomt
  // dat de sirene afhankelijk is van een onbedoeld zeer trage energiemeter.
  const policeEffectActive = status.activeEffects.some(e => !eigen(e.id));
  const crossed = (at: number) => Math.floor(status.chaseElapsed / at) !== Math.floor((status.chaseElapsed - dt) / at);
  if (!policeEffectActive && status.gapM > 25 && status.chaseElapsed > 35 && crossed(42) && activeerHulpmiddel(status, 'sirene')) {
    status.message = policeLine('sirene', status.stars, 0); status.messageRemaining = 4;
    events.push({ kind: 'hulpmiddel', hulpmiddel: 'sirene', actief: true }, { kind: 'bericht', tekst: status.message });
  } else if (!policeEffectActive && status.gapM > 15 && status.chaseElapsed > 55 && crossed(67) && activeerHulpmiddel(status, 'wegversperring')) {
    status.message = policeLine('wegversperring', status.stars, 0); status.messageRemaining = 4;
    events.push({ kind: 'hulpmiddel', hulpmiddel: 'wegversperring', actief: true }, { kind: 'bericht', tekst: status.message });
  }
  const has = (id: Hulpmiddel) => effectTijd(status,id)>0;
  status.playerSpeedKmh *= (has('adrenaline')?1.15:1)*(has('wegversperring')?.85:1);
  status.distanceM += status.playerSpeedKmh/3.6*dt;
  const target = (has('adrenaline')?-1.5:0)+(has('wegversperring')?1.5:0);
  status.gradeOffset += Math.max(-dt*.5,Math.min(dt*.5,target-status.gradeOffset));
  const effectSpeed = (has('sirene') ? 5 : 0) - (has('rookbom') ? 5 : 0);
  // Rookbom pauzeert alleen de escalatieklok, niet de speelduur.
  status.starProgress += dt - Math.min(dt, effectTijd(status, 'rookbom'));
  updateEffects(status,dt,events);
  const thresholds = sterMomenten(settings);
  while (status.stars < VLUCHTEN_CONFIG.maxStars && status.starProgress >= thresholds[status.stars - 1]!) {
    status.stars += 1;
    status.unitTransitions[status.stars] = { at: status.elapsed, from: unitPresence(status, status.stars, 0), to: 1 };
    status.maxStars = Math.max(status.maxStars, status.stars);
    const tekst = policeArrival[status.stars - 1]!;
    status.message = tekst;
    status.messageRemaining = 4;
    events.push({ kind: 'ster', sterren: status.stars }, { kind: 'bericht', tekst });
  }
  const ergGoal = VLUCHTEN_CONFIG.erg.starTargetsFtp[status.stars - 1] ?? VLUCHTEN_CONFIG.erg.warmupFtp;
  const ergStep = dt * VLUCHTEN_CONFIG.erg.rampFtpPerSecond;
  status.ergTargetFtp += Math.max(-ergStep, Math.min(ergStep, ergGoal - status.ergTargetFtp));
  const policeSpeed = Math.max(0, basisPolitieSnelheid(status.stars, settings.moeilijkheid, settings.duur) + survivalBonus(status.starProgress, settings) + effectSpeed);
  const ratio = status.power / Math.max(1, settings.ftp);
  status.policeSpeedKmh = policeSpeed;
  const previousGap = status.gapM;
  status.gapM = Math.max(VLUCHTEN_CONFIG.minGapM, status.gapM+(status.playerSpeedKmh-policeSpeed)/3.6*dt);
  status.gapTrend = status.gapM > previousGap + 0.02 * dt ? 1 : status.gapM < previousGap - 0.02 * dt ? -1 : 0;
  status.policeNear = Math.max(0,Math.min(1,1-status.gapM/VLUCHTEN_CONFIG.maxGapM));
  status.score += dt*(2+ratio*8)*(1+status.stars*.1);
  if (status.gapM <= VLUCHTEN_CONFIG.minGapM) {
    status.fase = 'gepakt';
    status.gapM = 0;
    status.bustReason = 'De politie heeft je ingehaald.';
    status.message = 'BUSTED!';
    status.messageRemaining = 0;
    events.push({ kind: 'gepakt' }, { kind: 'bericht', tekst: status.message });
  }
  if (status.fase === 'achtervolging' && settings.duur && status.chaseElapsed >= settings.duur) { status.fase='ontsnapt'; status.message='ESCAPED!'; }
  // Ordinary chatter follows the updated telemetry and never overwrites event messages.
  if (status.fase === 'achtervolging' && status.chaseElapsed >= status.nextChatterAt && status.messageRemaining <= 0) {
    const turn = status.chatterTurn++;
    const candidates: PoliceSituation[] = [];
    const ratio = status.filteredPower / Math.max(1, settings.ftp);
    if (status.gapTrend < 0) candidates.push('closing');
    if (status.gapTrend > 0) candidates.push('opening');
    if (input.power !== null && Number.isFinite(input.power)) {
      const previous = status.chatterPower;
      if (previous !== null && status.filteredPower - previous > settings.ftp*.08) candidates.push('powerUp');
      if (previous !== null && previous - status.filteredPower > settings.ftp*.08) candidates.push('powerDown');
      if (ratio > .9) candidates.push('highPower');
      if (ratio < .55) candidates.push('lowPower');
      status.chatterPower = status.filteredPower;
    }
    if (input.cadence !== null && Number.isFinite(input.cadence)) {
      const previous = status.chatterCadence;
      if (previous !== null && status.cadence - previous >= 8) candidates.push('cadenceUp');
      if (previous !== null && previous - status.cadence >= 8) candidates.push('cadenceDown');
      if (status.cadence < 70) candidates.push('lowCadence');
      if (status.cadence > 105) candidates.push('highCadence');
      status.chatterCadence = status.cadence;
    }
    if (status.energy >= VLUCHTEN_CONFIG.powerUps.adrenaline.cost && status.cooldown <= 0 && !status.activeEffects.some(e=>eigen(e.id))) candidates.push('energy');
    const changes = candidates.filter(k => k === 'powerUp' || k === 'powerDown' || k === 'cadenceUp' || k === 'cadenceDown');
    const pool = changes.length ? changes : candidates;
    const situation = status.gapM < 25 ? 'critical' : pool[turn % pool.length] ?? 'steady';
    status.message = policeLine(situation, status.stars, turn);
    status.messageRemaining = 6;
    status.nextChatterAt = status.chaseElapsed + 10;
    events.push({ kind: 'bericht', tekst: status.message });
  }
  return { events, done: status.fase === 'gepakt' || status.fase === 'ontsnapt' };
}

export function trainerInstelling(status: VluchtenStatus, settings: Instellingen): { mode: VluchtenMode; value: number } {
  if (settings.mode === 'erg') {
    const ratio = status.fase === 'gepakt' || status.fase === 'ontsnapt' ? VLUCHTEN_CONFIG.erg.recoveryFtp : status.ergTargetFtp;
    return {mode:'erg',value:Math.round(Math.max(50,Math.min(600,settings.ftp*ratio)))};
  }
  return {mode:'sim',value:(status.gear-12)*.35+status.gradeOffset};
}

/** Gedeelde audiovisuele intensiteit, uitsluitend tijdens de achtervolging. */
export function achtervolgingsIntensiteit(s: VluchtenStatus): number {
  if (s.fase !== "achtervolging") return 0;
  return Math.min(1, .12 + .48 * Math.max(0, Math.min(1, s.policeNear)) + .30 * Math.max(0, Math.min(1, s.stars / 6)) + (s.activeEffects.some(e => e.id === "sirene") ? .10 : 0));
}

/** Visual transition only; simulation time freezes on pause and capture. */
export function unitPresence(s: VluchtenStatus, level: number, fallback = Number(s.stars >= level)): number {
  const t = s.unitTransitions[level];
  if (!t) return fallback;
  const u = Math.max(0, Math.min(1, (s.elapsed - t.at) / 5));
  return t.from + (t.to - t.from) * u * u * (3 - 2 * u);
}
