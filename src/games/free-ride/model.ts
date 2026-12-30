// Free Ride – zuivere spelmodel-logica. Geen DOM, geen Bluetooth, geen klok: alles wordt meegegeven.
// Overgenomen uit v1.7.0 (klimSpeed, frUpdate, frSpawn, frPoliceEvent, frGearOff, stats).

export const GRADE_MIN = -20;
export const GRADE_MAX = 20;
export const GEAR_DEFAULT = 12;
export const GEAR_MIN = 1;
export const GEAR_MAX = 24;
export const POLICE_SPEED_MS = 80 / 3.6;     // 22,2 m/s (80 km/u), zoals v1
export const CHASE_CIV_MS = 75 / 3.6;        // vluchtauto 75 km/u

export type Theme = 'kust' | 'berg' | 'woestijn' | 'nacht';
export const THEMES: readonly { id: Theme; name: string; desc: string }[] = [
  { id: 'kust', name: 'Kustweg', desc: 'Zee, palmen en een kustweg bij zonsondergang.' },
  { id: 'berg', name: 'Bergpas', desc: 'Bergen, dennenbossen en een smalle pas hoog boven het dal.' },
  { id: 'woestijn', name: 'Woestijnweg', desc: 'Eindeloze zandvlakten en een hete zon boven een kaarsrechte weg.' },
  { id: 'nacht', name: 'Nachtweg', desc: 'Een verlaten weg door de nacht, verlicht door straatlantaarns.' },
];

export interface RiderInput {
  readonly power: number | null;    // W
  readonly cadence: number | null;  // rpm
  readonly speedKmh: number | null; // km/u van de trainer (als die snelheid meestuurt)
  readonly kg: number;              // gewicht van het profiel
  readonly hr?: number | null;      // hartslag (bpm), alleen voor statistieken
}

/** Snelheid (m/s). Met trainersnelheid: die. Anders: het model (v1-formule). */
export function riderSpeed(input: RiderInput, effGrade: number): number {
  if (input.speedKmh !== null) return input.speedKmh > 0 ? input.speedKmh / 3.6 : 0;
  const p = input.power ?? 0;
  const cad = input.cadence ?? 0;
  if (p <= 0 || cad <= 0) return 0;               // zonder trappen: stilstand
  const g = effGrade;
  const den = input.kg * Math.max(0.3, (9.81 * Math.max(0, g)) / 100 + 0.5);
  let v = Math.max(0.8, p / den) * 0.9;
  if (g < 0) v = Math.min(14, Math.max(v, 2 + -g * 0.6)); // afdaling: sneller met trappen
  return v;
}

/** Versnelling → effectieve helling-offset (v1: (gear-12)*0.35). */
export function gearOffset(gear: number): number {
  return (gear - GEAR_DEFAULT) * 0.35;
}

export const clampGrade = (g: number) => Math.min(GRADE_MAX, Math.max(GRADE_MIN, g));
export const clampGear = (g: number) => Math.min(GEAR_MAX, Math.max(GEAR_MIN, g));

// ---- verkeer en politie ----

export interface Entity {
  s: number;          // positie (m)
  v: number;          // snelheid (m/s), negatief = tegemoet
  opp: boolean;
  car: boolean;
  e: string;          // emoji
  pol?: boolean;
  flee?: boolean;
  leaderId?: number;  // achtervolging: id van de leider
  gap?: number;       // gewenste afstand tot de leider (m)
  id: number;
}

/** Eenvoudige, testbare random-bron. In de app: Math.random. */
export type Rng = () => number;

export interface WorldState {
  x: number;                  // afstand afgelegd (m)
  entities: Entity[];
  nextId: number;
  spawnT: number;             // s tot volgend verkeer
  eventT: number;             // s tot volgende politie-event
  polNear: number;            // nabijheid politie (0..1), voor visuele weergave
}

export function newWorld(rng: Rng): WorldState {
  return { x: 0, entities: [], nextId: 1, spawnT: 1, eventT: 60 + rng() * 240, polNear: 0 };
}

export function spawnTraffic(w: WorldState, rng: Rng): void {
  const car = rng() < 0.55;
  const opp = rng() < 0.4;
  const e = car
    ? (['🚗', '🚙', '🚕', '🚐'] as const)[Math.floor(rng() * 4)]!
    : (['🚴', '🚵'] as const)[Math.floor(rng() * 2)]!;
  const kmh = opp
    ? (car ? 40 + rng() * 15 : 14 + rng() * 6)
    : (car ? 35 + rng() * 15 : 12 + rng() * 8);
  const v = (opp ? -1 : 1) * kmh / 3.6 * (car ? 2 : 1);
  w.entities.push({ id: w.nextId++, s: w.x + 110 + rng() * 30, v, opp, car, e });
}

/** Politie-event: 45% politie langs (van achteren of tegemoet), 40% achtervolging, 15% niets. */
export function policeEvent(w: WorldState, rng: Rng): void {
  const r = rng();
  if (r < 0.45) {
    const fromBehind = rng() < 0.5;
    const n = rng() < 0.5 ? 1 : 2;
    for (let i = 0; i < n; i++) {
      w.entities.push(fromBehind
        ? { id: w.nextId++, s: w.x - 120 - i * 30, v: POLICE_SPEED_MS, opp: false, car: true, e: '🚓', pol: true }
        : { id: w.nextId++, s: w.x + 120 + i * 30, v: -POLICE_SPEED_MS, opp: true, car: true, e: '🚓', pol: true });
    }
  } else if (r < 0.85) {
    const civ: Entity = { id: w.nextId++, s: w.x - 110, v: CHASE_CIV_MS, opp: false, car: true, e: '🚗', flee: true };
    w.entities.push(civ);
    const n = 1 + Math.floor(rng() * 3);
    for (let i = 0; i < n; i++) {
      w.entities.push({ id: w.nextId++, s: civ.s - 40 * (i + 1), v: POLICE_SPEED_MS, opp: false, car: true, e: '🚓', pol: true, leaderId: civ.id, gap: 40 * (i + 1) });
    }
  }
}

/** Eén simulatiestap voor de wereld (verkeer, politie, nabijheid). Geen rijder-logica hier. */
export function stepWorld(w: WorldState, dt: number, riderSpeedMs: number, rng: Rng): void {
  w.x += riderSpeedMs * dt;
  w.spawnT -= dt;
  if (w.spawnT <= 0) { spawnTraffic(w, rng); w.spawnT = 2 + rng() * 4; }
  w.eventT -= dt;
  if (w.eventT <= 0) { w.eventT = 60 + rng() * 240; policeEvent(w, rng); }
  const byId = new Map(w.entities.map((e) => [e.id, e]));
  for (const e of w.entities) {
    const leader = e.leaderId !== undefined ? byId.get(e.leaderId) : undefined;
    if (leader && e.gap !== undefined) {
      const gap = leader.s - e.s;
      e.v = Math.max(leader.v - 1, Math.min(24, 22.2 + (gap - e.gap) * 0.25));
    }
  }
  for (const e of w.entities) e.s += e.v * dt;
  w.entities = w.entities.filter((e) => Math.abs(e.s - w.x) < 170);
  let nm = 0;
  for (const e of w.entities) if (e.pol) nm = Math.max(nm, 1 - Math.abs(e.s - w.x) / 160);
  w.polNear = w.polNear * 0.92 + Math.max(0, nm) * 0.08;
}

// ---- ritstatistieken ----

export interface RideStats {
  seconds: number;
  distanceM: number;
  sumPower: number; powerSeconds: number; maxPower: number;
  sumCad: number; cadSeconds: number;
  sumHr: number; hrSeconds: number; maxHr: number;
  maxSpeedKmh: number;
  maxGrade: number; minGrade: number;
  kilojoules: number;
}

export function emptyStats(): RideStats {
  return { seconds: 0, distanceM: 0, sumPower: 0, powerSeconds: 0, maxPower: 0, sumCad: 0, cadSeconds: 0,
    sumHr: 0, hrSeconds: 0, maxHr: 0, maxSpeedKmh: 0, maxGrade: 0, minGrade: 0, kilojoules: 0 };
}

/** Voegt één tijdstap toe aan de statistieken (zoals v1 frUpdate). */
export function accumulate(st: RideStats, dt: number, speedMs: number, input: RiderInput, grade: number): void {
  st.seconds += dt;
  st.distanceM += speedMs * dt;
  const p = input.power ?? 0;
  if (p > 0) { st.sumPower += p * dt; st.powerSeconds += dt; st.maxPower = Math.max(st.maxPower, p); st.kilojoules += (p * dt) / 1000; }
  const c = input.cadence ?? 0;
  if (c > 0) { st.sumCad += c * dt; st.cadSeconds += dt; }
  // hartslag wordt alleen geteld als die er is (zoals v1: S.hr)
  if (input.hr) { st.sumHr += input.hr * dt; st.hrSeconds += dt; st.maxHr = Math.max(st.maxHr, input.hr); }
  st.maxSpeedKmh = Math.max(st.maxSpeedKmh, speedMs * 3.6);
  st.maxGrade = Math.max(st.maxGrade, grade);
  st.minGrade = Math.min(st.minGrade, grade);
}

export function avg(sum: number, secs: number): number { return secs > 0 ? sum / secs : 0; }

export function clock(sec: number): string {
  const hh = Math.floor(sec / 3600), mm = Math.floor((sec % 3600) / 60), ss = Math.floor(sec % 60);
  const p = (n: number) => String(n).padStart(2, '0');
  return hh > 0 ? `${hh}:${p(mm)}:${p(ss)}` : `${p(mm)}:${p(ss)}`;
}
