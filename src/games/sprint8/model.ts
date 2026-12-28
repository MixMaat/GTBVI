// Sprint 8 (v1.7.0): pure spelregels en fasen. Geen Bluetooth, geen DOM.
// Bron: wanted-ride/index.html, regel 865–1027 (s8update2, s8endSprint, s8beginPrep, s8beginSprint, s8tgt2, s8zone).
// Schaal s en scènebreedte w worden meegegeven (v1: s = clamp(min(w/600, h/700), .45, 1.4), w = venster-breedte).
import { rivalIntervalFactor, rivalDialogue, sprintOpponent } from './rivals';
import { prijzen } from './geld';
import { S8_DL, S8_COOL, S8_WARM, S8_EIND, type S8Regel } from './data';

export type Diff = 'rustig' | 'normaal' | 'uitdagend';
export type Fase = 'warm' | 'prep' | 'sprint' | 'rest' | 'cool';

/** v1 S8LIN: acht waarden lineair van a tot b (afgerond). */
const lin = (a: number, b: number) => Array.from({ length: 8 }, (_, i) => Math.round(a + ((b - a) * i) / 7));
export const S8_DIF: Record<Diff, number[]> = { rustig: lin(130, 150), normaal: lin(150, 185), uitdagend: lin(185, 265) };

export const S8_CFG = { sprint: 30, rest: 90, warm: 150, cool: 150, restPct: 50, wAvg: 1, bonus: 50, wPeak: 10 } as const;
export const S8_TOT = 1170;          // warm 150 + 8×30 + 7×90 + cool 150
export const S8_PREP = 10;           // voorbereiding (s): starttrigger via timer; einde via startlijn
export const S8_LEVEL_MIN = -4, S8_LEVEL_MAX = 4;

/** v1 s8s(): schaal op basis van het venster, begrensd op 0.45…1.4. */
export function schaalVoor(vensterW: number, vensterH: number): number {
  return Math.max(0.45, Math.min(1.4, Math.min(vensterW / 600, vensterH / 700)));
}
export const S8_SIM_MIN = -10, S8_SIM_MAX = 15;

/** v1 gearRatio(): 0.9 + 0.07·(gear || 6). Standaard 6 (ongeacht de SIM-formule die 12 gebruikt). */
export function gearRatio(gear: number | undefined): number {
  return 0.9 + 0.07 * (gear || 6);
}

/** v1 SIM-helling: clamp((gear||12) − 12)·0.35 tot −10…+15 (alleen versnelling, geen parcours). */
export function simHelling(gear: number | undefined): number {
  return Math.max(S8_SIM_MIN, Math.min(S8_SIM_MAX, ((gear || 12) - 12) * 0.35));
}

/** v1 s8tgt2(): doelvermogen per fase (W). */
export function doelW(fase: Fase, sprint: number, diff: Diff, lvl: number, ftp: number): number {
  const k = sprint || 1;
  if (fase === 'sprint' || fase === 'prep') return Math.round((ftp * (S8_DIF[diff][k - 1]! + 5 * lvl)) / 100);
  if (fase === 'rest' || fase === 'cool') return Math.round((ftp * S8_CFG.restPct) / 100);
  return Math.round(ftp * 0.57);
}

/** v1 s8zone(): ondergrens [lo, hi] per fase. Alleen de ondergrens is in gebruik (kleur/melding). */
export function zone(fase: Fase): [number, number] {
  if (fase === 'sprint') return [95, Infinity];
  if (fase === 'rest') return [75, 85];
  if (fase === 'cool') return [80, 90];
  return [85, 95];
}

/** v1 muziekintensiteit per fase (s8 branch van audioFrame). */
export function s8Intensiteit(fase: Fase, power: number, doel: number): number {
  if (fase === 'sprint') return Math.min(1, 0.85 + 0.15 * Math.min(1, power / Math.max(1, doel)));
  return fase === 'rest' ? 0.25 : 0.1;
}

export function titel(total: number): string {
  return total < 4260 ? 'Rookie' : total < 7100 ? 'Contender' : total < 9940 ? 'Street Racer' : total < 12780 ? 'Sprint Specialist' : 'Vice City Champion';
}
export interface SprintRes { n: number; avg: number; peak: number; tg: number; score: number; tegen: number; afstand: number; tegenAfstand: number; achterstand: number; winnaar: string }

export interface Gebeurtenis {
  kind: 'regel' | 'sprintGewonnen' | 'einde';
  regel?: { k: string; tekst: string };
}

/** Spelstaat. Alle tijden in seconden, positie in scène-eenheden. */
export class Sprint8Sim {
  fase: Fase = 'warm';
  t: number = S8_CFG.warm;   // fasetimer (aftellen)
  pt = 0;                   // tijd in de huidige fase
  el = 0;                   // totale verstreken tijd
  prepT = 0;                // aftelling voorbereiding (weergave)
  sprint = 0;
  sprintT = 0;
  sum = 0;
  peak = 0;
  res: SprintRes[] = [];
  score = 0;
  tegenScore = 0;
  afstand = 0;
  tegenAfstand = 0;
  gewonnen = 0;
  lvl = 0;
  D = 0;                    // afgelegde afstand
  dLine = 0;                // startlijn
  dEnd = 0;                 // finishlijn (sprint)
  v = 0;
  off = 0;                  // voorsprong/achterstand van de tegenstander
  ox = 0;                   // positie tegenstander (gezet in de constructor)
  sx = 0;                   // positie speler (gezet in de constructor)
  oppOn = false;
  oppExit = false;
  exitDir = 1;
  flash = 0;
  alarm = 0;
  prepped = false;
  dlgT = 0;
  r = 1;
  private ambientAt = -Infinity;
  private dialogueTurns = new Map<string, number>();
  private wachtrij: S8Regel[] = [];
  private sendT = false;     // ERG-doel moet naar de trainer
  done = false;              // cool-down voltooid

  schaal = 1;
  breedte = 360;

  constructor(private diff: Diff, private ftp: number, private erg: boolean, schaal = 1, breedte = 360) {
    this.schaal = schaal;
    this.breedte = breedte;
    this.sx = -120 * schaal;            // v1 s8Start2: sx = −120·s, ox = w + 200·s
    this.ox = breedte + 200 * schaal;
    this.wachtrij = S8_WARM.slice();
  }

  /** Doel voor de huidige fase (W). */
  doel(): number { return doelW(this.fase, this.sprint, this.diff, this.lvl, this.ftp); }

  /** Vraagt of het ERG-doel naar de trainer moet worden gestuurd (en reset de vlag). */
  neemErgDoel(): number | null {
    if (!this.erg || !this.sendT) return null;
    this.sendT = false;
    return this.doel();
  }

  /** Niveauwijziging (v1 s8up/s8dn): alleen in sprint/voorbereiding/rust/cool wordt het doel nieuw. */
  verlaagNiveau(delta: number): void {
    this.lvl = Math.max(S8_LEVEL_MIN, Math.min(S8_LEVEL_MAX, this.lvl + delta));
    this.sendT = true;
  }

  private beginPrep(n: number, gebeurtenissen: Gebeurtenis[]): void {
    this.sprint = n; this.fase = 'prep'; this.prepT = S8_PREP; this.pt = 0;
    this.afstand = 0; this.tegenAfstand = 0;
    this.oppOn = true; this.oppExit = false; this.off = 0; this.ox = this.breedte + 160 * this.schaal;
    this.sprintT = 0; this.sum = 0; this.peak = 0; this.prepped = true;
    this.sendT = true;
    gebeurtenissen.push({ kind: 'regel', regel: { k: sprintOpponent(n), tekst: rivalDialogue(n)[0] } });
  }

  private beginSprint(gebeurtenissen: Gebeurtenis[]): void {
    this.fase = "sprint"; this.t = S8_CFG.sprint as number; this.pt = 0; this.sprintT = 0; this.sum = 0; this.peak = 0;
    this.flash = 1; this.off = 0; this.prepped = false;
    this.sendT = true;
    gebeurtenissen.push({ kind: 'regel', regel: { k: 'jax', tekst: 'Start! Trap door!' } });
    this.dlgT = 6;
  }

  private sprintRegel(r: number, gebeurtenissen: Gebeurtenis[], zl: number, cad: number): void {
    const rival = sprintOpponent(this.sprint);
    const key = cad < zl ? 'cadence' : r < .90 ? 'low' : this.afstand < this.tegenAfstand - 2 ? 'behind' : this.afstand > this.tegenAfstand + 2 ? 'ahead' : 'close';
    const lines: Record<string, readonly string[]> = {
      cadence: ['Cadans omhoog, zoek je snelle ritme!', 'Soepel rondtrappen. Vind je sprintcadans.'],
      low: ['Je zit onder je sprintdoel. Verhoog gecontroleerd.', 'Probeer je doelvermogen weer te vinden.'],
      behind: [rivalDialogue(this.sprint)[1], 'Ik lig voor, maar de streep is nog niet bereikt!'],
      ahead: ['Je hebt een voorsprong! Houd je ritme vast.', 'Sterk gereden. Blijf gecontroleerd tot de finish.'],
      close: ['Het ligt dicht bij elkaar!', 'Wiel aan wiel. Elke seconde telt.'],
    };
    const turn = this.dialogueTurns.get(key) ?? 0;
    this.dialogueTurns.set(key, turn + 1);
    const choices = lines[key]!;
    gebeurtenissen.push({ kind: 'regel', regel: { k: key === 'behind' ? rival : 'jax', tekst: choices[turn % choices.length]! } });
  }

  private endSprint(gebeurtenissen: Gebeurtenis[]): void {
    const avg = this.sum / Math.max(0.001, this.sprintT);
    const tg = this.doel();
    const uitslag = prijzen(this.sprint, this.afstand, this.tegenAfstand);
    this.res.push({ n: this.sprint, avg: Math.round(avg), peak: Math.round(this.peak), tg, ...uitslag });
    if (uitslag.winnaar === 'jij') { this.gewonnen++; gebeurtenissen.push({ kind: 'sprintGewonnen' }); }
    this.score += uitslag.score; this.tegenScore += uitslag.tegen;
    this.oppExit = true; this.exitDir = this.off >= 0 ? 1 : -1; this.flash = 0; this.prepped = false;
    if (this.sprint < 8) { this.fase = 'rest'; this.t = S8_CFG.rest as number; this.pt = 0; this.wachtrij = (S8_DL[this.sprint] || []).slice(); }
    else { this.fase = 'cool'; this.t = S8_CFG.cool as number; this.pt = 0; this.wachtrij = S8_COOL.map(r => r.t === 132 ? {...r, x: S8_EIND[titel(Math.round(this.score))] ?? r.x} : r); }
    this.sendT = true;
    const rival = sprintOpponent(this.sprint);
    gebeurtenissen.push({ kind: 'regel', regel: { k: rival, tekst: uitslag.winnaar === 'gelijk' ? 'Gelijkspel.' : rivalDialogue(this.sprint)[uitslag.winnaar === 'jij' ? 2 : 3] } });
  }

  /**
   * Eén tijdstap (v1 s8update2). `cad` en `power` komen van de trainer; `gear` is de versnelling (SIM).
   * Geeft de gebeurtenissen van deze stap terug (dialoogregels, gewonnen sprint, einde).
   */
  stap(dt: number, cad: number, power: number, gear: number | undefined): Gebeurtenis[] {
    const gebeurtenissen: Gebeurtenis[] = [];
    if (this.done) return gebeurtenissen;
    // Split steps at phase boundaries, including preparation inside recovery.
    const grens = this.fase === 'prep' ? this.prepT : this.fase === 'warm' || this.fase === 'rest' ? this.t - S8_PREP : this.t;
    if (dt > grens + 1e-8 && grens > 1e-8) return [...this.stap(grens, cad, power, gear), ...this.stap(dt - grens, cad, power, gear)];
    const c = Math.max(30, cad);
    const fw = this.breedte * 0.5;
    this.el += dt; this.pt += dt;
    while (this.wachtrij.length && this.wachtrij[0]!.t <= this.pt) {
      const e = this.wachtrij.shift()!;
      gebeurtenissen.push({ kind: 'regel', regel: { k: e.k, tekst: e.x } });
    }
    this.v = this.schaal * (this.fase === 'sprint' ? 6.5 : 1.6) * c * (this.erg ? 1 : gearRatio(gear));
    this.D += this.v * dt;
    if (this.fase === 'warm' || this.fase === 'rest') {
      this.t -= dt;
      if (!this.prepped && this.t <= S8_PREP + 1e-8) this.beginPrep(this.fase === 'warm' ? 1 : this.sprint + 1, gebeurtenissen);
    } else if (this.fase === 'prep') {
      this.prepT -= dt;
      if (this.prepT <= 1e-8) this.beginSprint(gebeurtenissen);
    } else if (this.fase === 'sprint') {
      this.t -= dt; this.sprintT += dt; this.sum += power * dt; this.peak = Math.max(this.peak, power);
      const tg = this.doel();
      this.r = power / tg;
      this.afstand += 6 * Math.max(0, power) / this.ftp * dt;
      this.tegenAfstand += 6 * tg * rivalIntervalFactor(this.sprint, (this.sprintT - dt) / S8_CFG.sprint, this.sprintT / S8_CFG.sprint) / this.ftp * dt;
      this.off = (this.afstand - this.tegenAfstand) * 4;
      this.dlgT -= dt;
      if (this.dlgT <= 0) { this.sprintRegel(this.r, gebeurtenissen, zone('sprint')[0], cad); this.dlgT = 6; }
      if (this.t <= 1e-8) this.endSprint(gebeurtenissen);
    } else if (this.fase === 'cool') {
      this.t -= dt;
      if (this.t <= 1e-8) { this.done = true; gebeurtenissen.push({ kind: 'einde' }); return gebeurtenissen; }
    }
    if (gebeurtenissen.some(g => g.kind==='regel')) this.ambientAt=this.el;
    if ((this.fase==='rest'||this.fase==='cool')&&this.pt>7&&this.t>12&&this.el-this.ambientAt>=14&&(!this.wachtrij[0]||this.wachtrij[0].t-this.pt>6)) {
      const key=this.fase==='cool'?'cool':power>this.doel()*1.25?'restHigh':'rest';
      const choices=key==='cool'?['Draai rustig uit.','Laat je benen ontspannen na de laatste ronde.']:key==='restHigh'?['Dit is je herstel. Neem iets gas terug.','Bewaar je energie voor de volgende ronde.']:['Neem de tijd om te herstellen.','Zoek een ontspannen trapritme.'];
      const turn=this.dialogueTurns.get(key)??0;this.dialogueTurns.set(key,turn+1);this.ambientAt=this.el;
      gebeurtenissen.push({kind:'regel',regel:{k:'jax',tekst:choices[turn%choices.length]!}});
    }
    if (this.fase === 'sprint') this.dEnd = this.D + Math.max(0, S8_CFG.sprint - this.sprintT) * this.v;
    this.sx = this.fase === 'cool' ? this.sx + 700 * this.schaal * dt : this.sx + (fw - this.sx) * Math.min(1, dt * 4);
    if (this.oppOn) {
      if (this.oppExit) { this.ox += 900 * this.schaal * this.exitDir * dt; if (this.ox > this.breedte + 120 * this.schaal || this.ox < -120 * this.schaal) this.oppOn = false; }
      else this.ox += (fw + this.off - this.ox) * Math.min(1, dt * 8);
    }
    this.flash = Math.max(0, this.flash - dt * 2);
    this.alarm += ((this.fase === 'sprint' ? 1 : 0) - this.alarm) * Math.min(1, dt * 4);
    return gebeurtenissen;
  }

  /** Gemiddelde en piek over alle gereden sprints (v1 s8end). */
  totalen(): { total: number; gehaald: number; avgAll: number; peakAll: number; titel: string } {
    const R = this.res;
    const total = Math.round(this.score);
    return {
      total,
      gehaald: this.gewonnen,
      avgAll: R.length ? Math.round(R.reduce((a, r) => a + r.avg, 0) / R.length) : 0,
      peakAll: R.length ? Math.max(...R.map((r) => r.peak)) : 0,
      titel: titel(total),
    };
  }
}
