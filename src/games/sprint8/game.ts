// Sprint 8 als zelfstandige v2-spelmodule (herstel van v1.7.0). Spelregels: model.ts.
// Trainer: één lease via de DeviceManager. ERG-doel alleen bij fasewissel en niveauwijziging (zoals v1).
// SIM: maximaal één commando per seconde, alleen versnelling (−10…+15). Geen stopcommando in dispose();
// het stopcommando komt via safeStop() bij lease-vrijgave. Resultaat alleen bij reason 'finished' na acht sprints.
import type { ControlLeaseHandle, GameContext, GameInstance, GameMeta, GameModule, GameResult, HudModel, RenderContext, RideSample, StopReason } from '../../types/game';
import { Sprint8Sim, type Diff, gearRatio, simHelling, zone, S8_CFG } from './model';

interface Params { kg: number; ftp: number; diff: Diff; mode: 'erg' | 'sim'; schaal: number; breedte: number }

const meta: GameMeta = {
  id: 'sprint8',
  title: 'Sprint 8',
  icon: '🏁',
  description: 'Acht sprints tegen zeven tegenstanders in Vice City.',
  category: 'training',
  order: 3,
  kind: 'offline',
  requires: { control: 'erg' },
  controls: [
    { action: 'gear-1', label: '▼ G' },
    { action: 'gear+1', label: '▲ G' },
    { action: 'lvl-1', label: '▼ NIV' },
    { action: 'lvl+1', label: '▲ NIV' },
  ],
};

const mmss = (sec: number) => {
  const s = Math.max(0, Math.ceil(sec - 1e-8));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

const FASE_LABEL = (f: string, n: number): string => ({ warm: 'WARMING-UP', prep: `SPRINT ${n} · START`, sprint: `SPRINT ${n}`, rest: 'HERSTEL', cool: 'COOLING-DOWN' } as Record<string, string>)[f] ?? '';

const sim8Module: GameModule = {
  meta,
  create(ctx: GameContext): GameInstance {
    let params: Params = { kg: 75, ftp: 200, diff: 'normaal', mode: 'sim', schaal: 1, breedte: 360 };
    let lease: ControlLeaseHandle | null = null;
    let sim: Sprint8Sim | null = null;
    let geenTrainer = false;
    let gear: number | undefined;      // versnelling (undefined = v1-standaard)
    let simT = 0;                      // SIM: seconden tot het volgende commando
    let startedAt = 0;
    let sampleAcc = 0;
    let samples: RideSample[] = [];
    let lastPower = 0, lastCad = 0, lastSpeed = 0, lastHr: number | null = null;
    let regelNr = 0, regelK = '', regelTekst = '', gewonnenNr = 0;
    let eindeBereikt = false;

    return {
      prepare(p: unknown) {
        const o = (p ?? {}) as Partial<Params>;
        params = { kg: o.kg ?? 75, ftp: o.ftp ?? 200, diff: o.diff ?? 'normaal', mode: o.mode ?? 'sim', schaal: o.schaal ?? 1, breedte: o.breedte ?? 360 };
      },
      start(startAt: number) {
        startedAt = startAt;
        samples = []; sampleAcc = 0; simT = 0; eindeBereikt = false;
        lease = ctx.device.requestControl(params.mode === 'erg' ? 'erg' : 'sim');
        if (!lease) {
          geenTrainer = true; lease = null; sim = null;
          ctx.log('warn', 'Sprint 8: geen trainerverbinding; de sessie start niet');
          return;
        }
        geenTrainer = false;
        sim = new Sprint8Sim(params.diff, params.ftp, params.mode === 'erg', params.schaal, params.breedte);
      },
      update(dt: number, frame) {
        if (!sim || !lease || geenTrainer || sim.done) return;
        const cad = frame.cadence ?? 0;
        const pw = frame.power ?? 0;
        lastCad = cad; lastPower = pw; lastHr = frame.heartRate ?? null;
        lastSpeed = frame.speed ?? cad * gearRatio(gear) * 0.35;
        const gebeurtenissen = sim.stap(dt, cad, pw, gear);
        for (const g of gebeurtenissen) {
          if (g.kind === 'regel' && g.regel) { regelNr++; regelK = g.regel.k; regelTekst = g.regel.tekst; }
          if (g.kind === 'sprintGewonnen') gewonnenNr++;
          if (g.kind === 'einde') eindeBereikt = true;
        }
        // ERG: doel alleen bij fasewissel of niveauwijziging
        const erg = sim.neemErgDoel();
        if (erg !== null) lease.setTargetPower(erg);
        // SIM: maximaal één commando per seconde (v1 simT)
        if (params.mode === 'sim') {
          simT -= dt;
          if (simT <= 0) { simT = 1; lease.setSimulation(simHelling(gear)); }
        }
        lease.touch();
        sampleAcc += dt;
        if (sampleAcc >= 1) {
          sampleAcc = 0;
          samples.push({ t: Math.round(sim.el * 1000), power: frame.power, cadence: frame.cadence, speedKmh: lastSpeed, heartRate: lastHr, gradePct: 0, distanceM: sim.D });
        }
      },
      render(_rc: RenderContext) {
        // Het beeld van Sprint 8 (scène, racers, HUD) staat in de UI-laag (sprint8-view.ts).
      },
      hud(): HudModel {
        const s = sim;
        const fase = s?.fase ?? 'warm';
        const doel = s ? s.doel() : 0;
        const zl = zone(fase)[0];
        const fields: HudModel['fields'] = [
          { key: '_fase', value: fase },
          { key: '_faseLabel', value: s ? FASE_LABEL(fase, s.sprint) : 'WARMING-UP' },
          { key: 'ronde', value: s ? s.sprint : 0 },
          { key: '_uitslag', value: JSON.stringify(s?.res.at(-1) ?? null) },
          { key: '_tegenScore', value: s?.tegenScore ?? 0 },
          { key: '_pt', value: s?.pt ?? 0 },
          { key: '_prepExact', value: s?.prepT ?? 0 },
          { key: 'score', value: s ? Math.round(s.score) : 0 },
          { key: 'tijd', value: mmss(s ? (fase === 'prep' ? s.prepT : s.t) : S8_CFG.warm) },
          { key: '_tijdLabel', value: fase === 'prep' ? 'START OVER' : 'FASE' },
          { key: '_prepT', value: s ? Math.ceil(s.prepT) : 0 },
          { key: 'power', value: Math.round(lastPower), unit: 'W' },
          { key: 'doel', value: doel, unit: 'W' },
          { key: 'pct', value: Math.round((doel / params.ftp) * 100), unit: '% FTP' },
          { key: 'cadence', value: Math.round(lastCad), unit: 'rpm' },
          { key: '_zl', value: zl },
          { key: 'gear', value: gear ?? (params.mode === 'sim' ? 12 : 6), unit: 'G' },
          { key: 'speed', value: lastSpeed, unit: 'km/u' },
          { key: 'lvl', value: s ? s.lvl : 0 },
          { key: 'ftp', value: params.ftp, unit: 'W' },
          { key: '_el', value: s ? s.el : 0 },
          { key: '_schaal', value: params.schaal },
          { key: 'hr', value: lastHr, unit: 'bpm' },
          { key: '_sprintGem', value: s && s.sprintT > 0 ? Math.round(s.sum / s.sprintT) : 0 },
          { key: '_sprintPiek', value: s ? Math.round(s.peak) : 0 },
          { key: '_sprintT', value: s ? s.sprintT : 0 },
          { key: '_D', value: s ? s.D : 0 },
          { key: '_dLine', value: s ? s.dLine : 0 },
          { key: '_dEnd', value: s ? s.dEnd : 0 },
          { key: '_sx', value: s ? s.sx : -120 },
          { key: '_ox', value: s ? s.ox : 0 },
          { key: '_oppOn', value: s && s.oppOn ? 1 : 0 },
          { key: '_flash', value: s ? s.flash : 0 },
          { key: '_alarm', value: s ? s.alarm : 0 },
          { key: '_off', value: s ? s.off : 0 },
          { key: '_regelNr', value: regelNr },
          { key: '_regelK', value: regelK },
          { key: '_regelTekst', value: regelTekst },
          { key: '_gewonnenNr', value: gewonnenNr },
          { key: '_erg', value: params.mode === 'erg' ? 1 : 0 },
          { key: '_fout', value: geenTrainer ? 1 : 0 },
          { key: '_done', value: eindeBereikt ? 1 : 0 },
        ];
        return { fields };
      },
      handle(action: string) {
        if (!sim) return;
        if (action === 'gear+1') gear = Math.min(24, (gear ?? 12) + 1);
        else if (action === 'gear-1') gear = Math.max(1, (gear ?? 12) - 1);
        else if (action === 'lvl+1') sim.verlaagNiveau(1);
        else if (action === 'lvl-1') sim.verlaagNiveau(-1);
      },
      pause() {},      // geen pauze (shell-beleid)
      resume() {},
      partialResult(): GameResult {
        const totals = sim?.totalen();
        return { gameId: 'sprint8', startedAt, durationS: sim?.el ?? 0, partial: true, samples,
          metrics: [
            { name: 'afstand', value: (sim?.D ?? 0) / 1000, unit: 'km' },
            { name: 'afgeronde sprints', value: sim?.res.length ?? 0, unit: 'van 8' },
            { name: 'SPRINTS GEHAALD', value: totals?.gehaald ?? 0, unit: 'van 8' },
            ...(sim?.res.length ? [{ name: 'GEM. SPRINTVERMOGEN', value: totals?.avgAll ?? 0, unit: 'W' }, { name: 'PIEK', value: totals?.peakAll ?? 0, unit: 'W' }] : []),
            { name: 'voorlopige score', value: Math.round(sim?.score ?? 0), unit: '$' },
          ] };
      },
      stop(reason: StopReason): GameResult | null {
        // Alleen een volledig afgeronde sessie (acht sprints) telt als resultaat.
        if (reason !== 'finished' || !sim || !sim.done || geenTrainer) return null;
        const t = sim.totalen();
        return {
          gameId: 'sprint8',
          startedAt,
          durationS: sim.el,
          metrics: [
            { name: 'GELD', value: t.total, unit: '$' },
            { name: 'TEGENSTANDER', value: sim.tegenScore, unit: '$' },
            { name: 'SPRINTS GEHAALD', value: t.gehaald, unit: 'van 8' },
            { name: 'GEM. SPRINTVERMOGEN', value: t.avgAll, unit: 'W' },
            { name: 'PIEK', value: t.peakAll, unit: 'W' },
            { name: 'titel', value: 0, unit: t.titel },
            ...sim.res.flatMap((r) => [
              { name: `R${r.n} gem`, value: r.avg, unit: 'W' },
              { name: `R${r.n} piek`, value: r.peak, unit: 'W' },
              { name: `R${r.n} doel`, value: r.tg, unit: 'W' },
              { name: `R${r.n} tegen`, value: r.tegen, unit: '$' },
              { name: `R${r.n} afstand`, value: r.afstand, unit: 'm' },
              { name: `R${r.n} tegenafstand`, value: r.tegenAfstand, unit: 'm' },
              { name: `R${r.n} geld`, value: r.score, unit: '$' },
            ]),
          ],
          samples,
        };
      },
      dispose() {
        // Lease vrijgeven; het stopcommando komt via safeStop() bij lease-vrijgave. Geen extra commando hier.
        lease?.release();
        lease = null;
        sim = null;
      },
    };
  },
};

export default sim8Module;
