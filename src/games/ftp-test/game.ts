// FTP-test als zelfstandige v2-spelmodule (fase 2A). ERG-ramp zoals in v1.7.0.
// Beleid (shell, SPEL_BELEID): geen pauze; achtergrond en verbindingsverlies breken af; geen opslag bij afbreken.
// Resultaat alleen bij reason === 'finished' en een geldige voltooide ramp. Geen stopcommando in dispose():
// het stopcommando komt via safeStop() bij lease-vrijgave.
import type { ControlLeaseHandle, GameContext, GameInstance, GameMeta, GameModule, GameResult, HudModel, RenderContext, RideSample, StopReason } from '../../types/game';
import { FTP_FACTOR, ftpUitStap, laatsteVoltooideStap, rampDoel, wattPerKg, WARMUP_S, COOLDOWN_S, MAX_TEST_W, ftpStars, BUSTED_S } from './model';

import { snelheidKmh } from '../vluchten/model';

interface Params { kg: number; ftp: number }

const meta: GameMeta = {
  id: 'ftp-test',
  title: 'Most Wanted – FTP Survival',
  icon: '⚡',
  description: 'ERG-ramp om je FTP te bepalen: 100 W, +20 W per minuut.',
  category: 'training',
  order: 2,
  kind: 'offline',
  requires: { control: 'erg' },
  controls: [],
};

const mmss = (sec: number) => {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

const ftpTestModule: GameModule = {
  meta,
  create(ctx: GameContext): GameInstance {
    let params: Params = { kg: 75, ftp: 200 };
    let fase: 'idle' | 'lopend' | 'klaar' | 'gestopt' = 'idle';
    let lease: ControlLeaseHandle | null = null;
    let geenTrainer = false;
    let eindBereikt = false;          // duur bereikt of cadansstop: de test is normaal voltooid
    let t = 0;
    let laag = 0;
    let lowPower = 0, rampTime = 0, recovery = 0, completedStep = 0, distance = 0;
    let phase: 'warm' | 'ramp' | 'busted' | 'cool' = 'warm';
    let stars = 0;
    let visualDistance = 0, visualSpeed = 0, visualElapsed = 0;
    let powerWindow: { power: number; dt: number }[] = [];
    const recoveryW = () => Math.max(50, Math.min(100, Math.round(params.ftp * .5)));
    const target = () => phase === 'ramp' ? rampDoel(rampTime) : recoveryW();                     // cadansteller (s)
    let verzondenDoel = -1;
    let lastCad = 0;
    let dialogueCadence: number|null=null, dialoguePower: number|null=null;
    let lastPower = 0;
    let lastHr: number | null = null;
    let lastSpeed = 0;                // alleen voor weergave
    let startedAt = 0;
    let sampleAcc = 0;
    let samples: RideSample[] = [];

    return {
      prepare(p: unknown) {
        const o = (p ?? {}) as Partial<Params>;
        params = { kg: o.kg ?? 75, ftp: o.ftp ?? 200 };
        fase = 'idle';
      },
      start(startAt: number) {
        startedAt = startAt;
        powerWindow = []; visualDistance = visualSpeed = visualElapsed = 0;
        t = 0; laag = 0; lowPower = rampTime = recovery = completedStep = distance = stars = 0; phase = 'warm'; verzondenDoel = -1; eindBereikt = false; sampleAcc = 0; samples = [];
        lease = ctx.device.requestControl('erg');
        if (!lease) {
          geenTrainer = true;
          lease = null;
          ctx.log('warn', 'FTP-test: geen trainerverbinding; de test start niet');
          fase = 'klaar';
          return;
        }
        geenTrainer = false;
        lease.setTargetPower(target());
        verzondenDoel = target();
        fase = 'lopend';
      },
      update(dt: number, frame) {
        if (fase !== 'lopend' || !lease || eindBereikt || dt <= 0) return;
        t += dt;
        const cad = frame.cadence ?? 0;
        dialogueCadence=frame.cadence;dialoguePower=frame.power;
        lastCad = cad;
        lastPower = frame.power ?? 0;
        lastHr = frame.heartRate ?? null;
        lastSpeed = frame.speed ?? 0;
        distance += Math.max(0, lastSpeed) * dt / 3.6;
        visualSpeed = snelheidKmh({ power: frame.power, cadence: frame.cadence, speedKmh: frame.speed }, params.ftp);
        if (phase === 'warm' || phase === 'ramp') { visualDistance += visualSpeed * dt / 3.6; visualElapsed += dt; }
        powerWindow.push({ power: lastPower, dt });
        let excess = powerWindow.reduce((sum, p) => sum + p.dt, 0) - 3;
        while (excess > 0 && powerWindow.length) {
          const first = powerWindow[0]!;
          if (first.dt <= excess) { excess -= first.dt; powerWindow.shift(); }
          else { first.dt -= excess; excess = 0; }
        }
        const avgPower = powerWindow.reduce((sum,p)=>sum+p.power*p.dt,0) / powerWindow.reduce((sum,p)=>sum+p.dt,0);
        if (phase === 'warm' && t >= WARMUP_S) phase = 'ramp';
        else if (phase === 'ramp') {
          const old = rampTime;
          const stepTarget = rampDoel(old);
          rampTime += dt;
          const eligible = Math.max(0, rampTime - Math.max(old, Math.floor(old / 60) * 60 + 5));
          const onvoldoendeVermogen = avgPower < .9 * stepTarget;
          laag = cad < 60 && onvoldoendeVermogen ? laag + eligible : 0;
          lowPower = onvoldoendeVermogen ? lowPower + eligible : 0;
          if (laag >= 5 || lowPower >= 10) { phase = 'busted'; recovery = 0; }
          else if (Math.floor(rampTime / 60) > Math.floor(old / 60)) {
            completedStep = laatsteVoltooideStap(rampTime);
            laag = lowPower = 0;
            if (rampDoel(rampTime) > MAX_TEST_W) { phase = 'busted'; recovery = 0; }
          }
          stars = ftpStars(rampDoel(rampTime), params.ftp);
        } else if (phase === 'busted' || phase === 'cool') {
          recovery += dt;
          if (recovery >= BUSTED_S) phase = 'cool';
          if (recovery >= BUSTED_S + COOLDOWN_S) { eindBereikt = true; lease.release(); lease = null; return; }
        }
        const doel = target();
        if (doel !== verzondenDoel) { lease.setTargetPower(doel); verzondenDoel = doel; }
        lease.touch();
        sampleAcc += dt;
        if (sampleAcc >= 1) {
          sampleAcc = 0;
          samples.push({ t: Math.round(t * 1000), power: frame.power, cadence: frame.cadence, speedKmh: frame.speed, heartRate: lastHr, gradePct: 0, distanceM: distance });
        }

      },
      render(rc: RenderContext) {
        // The shared chase scene is drawn by the FTP view from the HUD.
        rc.text(geenTrainer ? 'Verbind eerst je trainer' : 'MOST WANTED', 16, 32);
      },
      hud(): HudModel {
        return { fields: [
          { key: 'time', value: mmss(t) },
          { key: 'doel', value: target(), unit: 'W' },
          { key: 'power', value: Math.round(lastPower), unit: 'W' },
          { key: 'cadence', value: Math.round(lastCad), unit: 'rpm' },
          { key: 'laatste', value: completedStep, unit: 'W' },
          { key: 'hr', value: lastHr, unit: 'bpm' },
          { key: 'speed', value: lastSpeed, unit: 'km/u' },
          { key: 'verstreken', value: Math.round(t) },
          { key: 'resterend', value: Math.ceil(phase === 'warm' ? Math.max(0, WARMUP_S-t) : phase === 'ramp' ? 60-rampTime%60 : phase === 'busted' ? Math.max(0, BUSTED_S-recovery) : Math.max(0, BUSTED_S+COOLDOWN_S-recovery)) },
          { key: 'phase', value: phase }, { key: '_stars', value: phase === 'ramp' ? Math.max(ftpStars(target(), params.ftp),stars) : 0 },
          { key: '_dialogueCadence', value: dialogueCadence }, { key: '_dialoguePower', value: dialoguePower },
          { key: '_visualDistance', value: visualDistance }, { key: '_visualSpeed', value: visualSpeed }, { key: '_visualElapsed', value: visualElapsed },
          { key: 'distance', value: distance }, { key: 'estimate', value: ftpUitStap(completedStep) },
          { key: '_chaseElapsed', value: rampTime }, { key: '_polNear', value: phase === 'ramp' ? .7 : 0 },
          { key: '_done', value: eindBereikt ? 1 : 0 },     // de shell rondt af met reason 'finished'
        ] };
      },
      handle(action) {
        if (action === 'bekijk-resultaat' && (phase === 'busted' || phase === 'cool')) eindBereikt = true;
      },
      pause() {},    // geen pauze in de FTP-test (shell-beleid)
      resume() {},
      partialResult(): GameResult {
        return { gameId: 'ftp-test', startedAt, durationS: t, partial: true, samples,
          metrics: [{ name: 'afstand', value: distance / 1000, unit: 'km' },
            { name: 'laatste stap', value: completedStep, unit: 'W' }] };
      },
      stop(reason: StopReason): GameResult | null {
        fase = 'gestopt';
        // Alleen een normaal voltooide test levert een resultaat op. Afbreken en verlies: nooit.
        if (reason !== 'finished' || geenTrainer || !eindBereikt) return null;
        const stap = completedStep;
        const ftp = ftpUitStap(stap);
        if (ftp === null) return null;
        return {
          gameId: 'ftp-test',
          startedAt,
          durationS: t,
          metrics: [
            { name: 'FTP', value: ftp, unit: 'W' },
            { name: 'laatste stap', value: stap, unit: 'W' },
            { name: 'vorige FTP', value: params.ftp, unit: 'W' },
            { name: 'verschil', value: ftp - params.ftp, unit: 'W' },
            { name: 'W/kg', value: wattPerKg(ftp, params.kg), unit: 'W/kg' },
            { name: 'methode: ERG-RAMP', value: Math.round(FTP_FACTOR * 100), unit: '% van stap' },
          ],
          samples,
        };
      },
      dispose() {
        // Lease vrijgeven; het stopcommando komt via safeStop() bij lease-vrijgave. Geen extra commando hier.
        lease?.release();
        lease = null;
        fase = 'gestopt';
      },
    };
  },
};

export default ftpTestModule;
