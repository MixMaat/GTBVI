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
  gear: number; cooldown: number; policeCooldown: number; filteredPower: number; gradeOffset: number; strongTime: number;
  powerWindow: { power: number; seconds: number }[];
  powerSum: number; cadenceSum: number; usedPowerUps: number; starsLost: number; effectSerial: number; lastEffect: Hulpmiddel | null;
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
    powerWindow: [], powerSum: 0, cadenceSum: 0, usedPowerUps: 0, starsLost: 0, effectSerial: 0, lastEffect: null, fase: 'op-de-vlucht', gear: 12, cooldown: 0, policeCooldown: 0, filteredPower: 0, gradeOffset: 0, strongTime: 0, elapsed: 0, chaseElapsed: 0, distanceM: 0, gapM: VLUCHTEN_CONFIG.startGapM,
    stars: 0, starProgress: 0, energy: VLUCHTEN_CONFIG.energy.start, policeEnergy: 100,
    playerSpeedKmh: 0, policeSpeedKmh: 0, power: 0, cadence: 0, activeEffects: [],
    message: 'Je bent op de vlucht! De politie is nog niet onderweg.', messageRemaining: 5,
    smokeRemaining: 0, roadblockRemaining: 0, roadblockPassed: 0, roadblockSuccess: null,
    policeNear: 0, score: 0, maxPower: 0, maxStars: 0, bustReason: '', storyIndex: 0, nextChatterAt: 18,
  };
}

export function snelheidKmh(input: FietsInput, ftp: number): number {
  return 36 * Math.max(0, Number.isFinite(input.power) ? input.power! : 0) / Math.max(1, ftp);
}

export function energiePerSeconde(power: number, ftp: number): number {
  const r = power / Math.max(1, ftp);
  return r < .5 ? 0 : r < .7 ? .25 : r < .9 ? .5 : r < 1.1 ? 1 : r < 1.3 ? 1.5 : 2;
}
const eigen = (id: Hulpmiddel) => id === 'adrenaline' || id === 'rookbom';
export function activeerHulpmiddel(s: VluchtenStatus, id: Hulpmiddel): boolean {
  const player = eigen(id);
  if (s.fase !== 'achtervolging' || s.activeEffects.some(e => eigen(e.id) === player)) return false;
  if ((player ? s.energy : s.policeEnergy) < 50 || (player ? s.cooldown : s.policeCooldown) > 0) return false;
  if (player) s.energy -= 50; else s.policeEnergy -= 50;
  s.activeEffects.push({id, resterend: 15});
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
  status.maxStars = 1;
  status.starProgress = 0;
  status.chaseElapsed = 0;
  status.message = 'Eenheid 12: verdachte in zicht! Achtervolging inzetten!';
  status.messageRemaining = 6;
  events.push({ kind: 'bericht', tekst: status.message }, { kind: 'ster', sterren: 1 });
}

function policeSpeedDelta(s: VluchtenStatus, ftp: number, difficulty: Moeilijkheid): number {
  // De politie rijdt relatief ten opzichte van de actuele snelheid van de vluchter.
  // Daardoor kan de voorsprong zowel groeien als afnemen; de eerdere vaste
  // FTP-ratio liet de voorsprong bij veel simulatorinstellingen naar 140 m lopen.
  const escalation = -4.5 + (Math.max(1, s.stars) - 1) * 1.2;
  const performance = Math.max(-1.2, Math.min(1.2, (s.filteredPower / Math.max(1, ftp) - 0.75) * 2.4));
  return escalation - performance + MOEILIJKHEID[difficulty].policeOffsetKmh;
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
    { tijd: 4, tekst: 'Met een tas vol geld spring je op je fiets.' },
    { tijd: 9, tekst: 'Politiecentrale: melding overval supermarkt. Signalement bekend.' },
    { tijd: 14, tekst: 'Verdachte is op een wielrenfiets gesprongen en vertrokken in oostelijke richting.' },
    { tijd: 19, tekst: 'Eenheid 912 vertrekt naar de locatie.' },
    { tijd: 24, tekst: 'Zoek rustig je ritme. Je hebt een kleine voorsprong.' },
    { tijd: 30, tekst: 'In de verte hoor je sirenes. Ze zijn nog ver weg.' },
    { tijd: 38, tekst: 'Zoek je cadans: tussen 85 en 105 omwentelingen per minuut houd je tempo.' },
    { tijd: 52, tekst: 'De achtervolging is begonnen. Houd je voorsprong in de gaten!' },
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
  // Korte, contextgevoelige meldingen zoals in de oorspronkelijke Wanted Ride-versie.
  // Vast ritme en vaste keuzes: geen willekeurige spam en goed reproduceerbaar in tests.
  if (status.chaseElapsed >= status.nextChatterAt) {
    // Kies meldingen op basis van de actuele afstand en situatie, niet alleen
    // op een eerder frame opgeslagen nabijheidswaarde.
    const gap = Math.max(0, status.gapM);
    let tekst = 'Politiecentrale: eenheden volgen de route. Blijf de verdachte in beeld houden.';
    if (gap <= 25) tekst = 'Eenheid 912: ik zit direct achter je! We komen eraan!';
    else if (gap <= 55) tekst = 'Eenheid 912: de afstand wordt klein. Je kunt ons bijna horen!';
    else if (gap >= 180) tekst = 'Politiecentrale: de verdachte heeft voorlopig afstand genomen. Eenheden blijven zoeken.';
    else if (status.stars >= 4) tekst = 'Politiecentrale: meerdere eenheden zijn ingezet. De helikopter houdt de omgeving in beeld.';
    else if (status.cadence < 70 || status.playerSpeedKmh < 12) tekst = 'Politiecentrale: verdachte vertraagt. Eenheid 912, probeer de afstand te verkleinen!';
    else if (status.cadence >= 85 && status.cadence <= 105) tekst = 'Je begeleider: goed ritme. Houd die cadans vast en blijf uit hun handen.';
    else if (status.power > settings.ftp * 0.9) tekst = 'Politiecentrale: verdachte levert veel vermogen. Extra eenheid wordt opgeroepen.';
    status.message = tekst;
    status.messageRemaining = 6;
    status.nextChatterAt += 24;
    events.push({ kind: 'bericht', tekst });
  }
  if (!status.activeEffects.some(e=>eigen(e.id))) status.energy = Math.min(100,status.energy+dt*energiePerSeconde(status.filteredPower,settings.ftp));
  status.policeEnergy = Math.min(100, status.policeEnergy + 0.35 * dt);
  // Politie-AI gebruikt hulpmiddelen op voorspelbare intervallen. Dit voorkomt
  // dat de sirene afhankelijk is van een onbedoeld zeer trage energiemeter.
  const policeEffectActive = status.activeEffects.some(e => !eigen(e.id));
  const crossed = (at: number) => Math.floor(status.chaseElapsed / at) !== Math.floor((status.chaseElapsed - dt) / at);
  if (!policeEffectActive && status.policeEnergy >= 50 && status.gapM > 25 && status.chaseElapsed > 35 && crossed(42)) {
    status.policeEnergy -= 50;
    status.activeEffects.push({ id: 'sirene', resterend: 15 });
    status.effectSerial++; status.lastEffect = 'sirene';
    status.message = 'De politie zet de sirenes aan en voert de druk op!'; status.messageRemaining = 4;
    events.push({ kind: 'hulpmiddel', hulpmiddel: 'sirene', actief: true }, { kind: 'bericht', tekst: status.message });
  } else if (!policeEffectActive && status.policeEnergy >= 50 && status.gapM > 15 && status.chaseElapsed > 55 && crossed(67)) {
    status.policeEnergy -= 50;
    status.activeEffects.push({ id: 'wegversperring', resterend: 15 });
    status.message = 'Pas op! De politie zet een wegversperring op!'; status.messageRemaining = 4;
    events.push({ kind: 'hulpmiddel', hulpmiddel: 'wegversperring', actief: true }, { kind: 'bericht', tekst: status.message });
  }
  const has = (id: Hulpmiddel) => effectTijd(status,id)>0;
  status.playerSpeedKmh *= (has('adrenaline')?1.15:1)*(has('wegversperring')?.85:1);
  status.distanceM += status.playerSpeedKmh/3.6*dt;
  const target = (has('adrenaline')?-1.5:0)+(has('wegversperring')?1.5:0);
  status.gradeOffset += Math.max(-dt*.5,Math.min(dt*.5,target-status.gradeOffset));
  const policeDelta = policeSpeedDelta(status, settings.ftp, settings.moeilijkheid);
  // De politie heeft een eigen minimumsnelheid. Zonder deze ondergrens werd
  // de politie bij stilstand van de speler óók stilgezet, waardoor de
  // achtervolging nooit kon eindigen als de speler stopte met trappen.
  const policeMinimum = VLUCHTEN_CONFIG.policeBaseSpeedKmh
    + (Math.max(1, status.stars) - 1) * VLUCHTEN_CONFIG.policeStarSpeedBonusKmh;
  const policeSpeed = Math.max(
    policeMinimum,
    status.playerSpeedKmh + policeDelta + (has('sirene') ? 5 : 0) - (has('rookbom') ? 5 : 0),
  );
  updateEffects(status,dt,events);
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

  status.strongTime = ratio >= 1.1 ? status.strongTime + dt : 0;
  if (status.strongTime >= 30 && status.stars > 1) { status.stars--; status.starsLost++; status.starProgress=0; status.strongTime=0; events.push({kind:'ster',sterren:status.stars}); }
  status.policeSpeedKmh = policeSpeed;
  // Bewaar de werkelijke voorsprong. maxGapM is alleen het bereik waarop
  // nabijheidsfeedback (geluid/lichten) wordt genormaliseerd; het is geen
  // fysieke bovengrens voor de afstand. Anders bleef de HUD exact op 140 m
  // staan zodra de speler sneller was dan de politie.
  status.gapM = Math.max(
    VLUCHTEN_CONFIG.minGapM,
    status.gapM + (status.playerSpeedKmh - policeSpeed) / 3.6 * dt,
  );
  status.policeNear = Math.max(0, Math.min(1, 1 - status.gapM / VLUCHTEN_CONFIG.maxGapM));
  status.score += dt*(2+ratio*8)*(1+status.stars*.1);
  if (status.gapM <= VLUCHTEN_CONFIG.minGapM) {
    status.fase = 'gepakt';
    status.gapM = 0;
    status.bustReason = 'De politie heeft je ingehaald.';
    status.message = 'BUSTED! Je bent aangehouden.';
    status.messageRemaining = 0;
    events.push({ kind: 'gepakt' }, { kind: 'bericht', tekst: status.message });
  }
  if (status.fase === 'achtervolging' && settings.duur && status.chaseElapsed >= settings.duur) { status.fase='ontsnapt'; status.message='ESCAPED!'; }
  return { events, done: status.fase === 'gepakt' || status.fase === 'ontsnapt' };
}

export function trainerInstelling(status: VluchtenStatus, settings: Instellingen): { mode: VluchtenMode; value: number } {
  if (settings.mode === 'erg') return {mode:'erg',value:Math.max(50,Math.min(600,settings.ftp*.65))};
  return {mode:'sim',value:(status.gear-12)*.35+status.gradeOffset};
}

/** Gedeelde audiovisuele intensiteit, uitsluitend tijdens de achtervolging. */
export function achtervolgingsIntensiteit(s: VluchtenStatus): number {
  if (s.fase !== "achtervolging") return 0;
  const proximity = Math.max(0, Math.min(1, s.policeNear));
  const deployment = Math.max(0, Math.min(1, s.stars / 6));
  const sirenActive = s.activeEffects.some(e => e.id === 'sirene');
  // Nabijheid weegt het zwaarst; meer sterren maken de achtervolging hoorbaar
  // drukker. De sirene-aanzet versterkt tijdelijk het bestaande geluidsbeeld.
  return Math.min(1, .06 + .58 * proximity + .28 * deployment + (sirenActive ? .08 : 0));
}
