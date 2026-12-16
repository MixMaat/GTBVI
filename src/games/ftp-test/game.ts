// FTP-test als zelfstandige v2-spelmodule (fase 2A). ERG-ramp zoals in v1.7.0.
// Beleid (shell, SPEL_BELEID): geen pauze; achtergrond en verbindingsverlies breken af; geen opslag bij afbreken.
// Resultaat alleen bij reason === 'finished' en een geldige voltooide ramp. Geen stopcommando in dispose():
// het stopcommando komt via safeStop() bij lease-vrijgave.
import type { ControlLeaseHandle, GameContext, GameInstance, GameMeta, GameModule, GameResult, HudModel, RenderContext, RideSample, StopReason } from '../../types/game';
import { DUUR_S, RAMP_START_W, FTP_FACTOR, cadansStop, ftpUitStap, laatsteVoltooideStap, rampDoel, volgendeLaagTijd, wattPerKg } from './model';

interface Params { kg: number; ftp: number }

const meta: GameMeta = {
  id: 'ftp-test',
  title: 'FTP-test',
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
    let laag = 0;                     // cadansteller (s)
    let verzondenDoel = -1;
    let lastCad = 0;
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
        t = 0; laag = 0; verzondenDoel = -1; eindBereikt = false; sampleAcc = 0; samples = [];
        lease = ctx.device.requestControl('erg');
        if (!lease) {
          geenTrainer = true;
          lease = null;
          ctx.log('warn', 'FTP-test: geen trainerverbinding; de test start niet');
          fase = 'klaar';
          return;
        }
        geenTrainer = false;
        lease.setTargetPower(RAMP_START_W);
        verzondenDoel = RAMP_START_W;
        fase = 'lopend';
      },
      update(dt: number, frame) {
        if (fase !== 'lopend' || !lease) return;
        t += dt;
        const cad = frame.cadence ?? 0;
        lastCad = cad;
        lastPower = frame.power ?? 0;
        lastHr = frame.heartRate ?? null;
        lastSpeed = frame.speed ?? 0;
        laag = volgendeLaagTijd(laag, t, dt, cad);
        const doel = rampDoel(t);
        if (doel !== verzondenDoel) { lease.setTargetPower(doel); verzondenDoel = doel; }   // alleen bij wijziging
        lease.touch();
        sampleAcc += dt;
        if (sampleAcc >= 1) {
          sampleAcc = 0;
          samples.push({ t: Math.round(t * 1000), power: frame.power, cadence: frame.cadence, speedKmh: frame.speed, heartRate: lastHr, gradePct: 0, distanceM: 0 });
        }
        if (t >= DUUR_S || cadansStop(laag)) eindBereikt = true;
      },
      render(rc: RenderContext) {
        // Tekst volgt de laatst gezette vulkleur: vóór elke tekst zetten we de donkere tekstkleur
        // met een nul-breed vlak (het tekencontract heeft geen aparte kleur voor tekst).
        const tekstKleur = () => rc.rect(0, 0, 0, 0, '#1a0f2e');
        rc.rect(0, 0, 360, 240, '#f3e9ff');
        tekstKleur();
        rc.text(geenTrainer ? 'Verbind eerst je trainer' : 'FTP-RAMP', 16, 32);
        rc.text(`Doel ${rampDoel(t)} W`, 16, 70);
        const bw = Math.min(328, (rampDoel(t) / 400) * 328);
        rc.rect(16, 90, 328, 16, '#cfc2e6');
        rc.rect(16, 90, bw, 16, '#ff2e97');
        tekstKleur();
        rc.text(`Laatste stap: ${laatsteVoltooideStap(t)} W`, 16, 130);
      },
      hud(): HudModel {
        return { fields: [
          { key: 'time', value: mmss(t) },
          { key: 'doel', value: rampDoel(t), unit: 'W' },
          { key: 'power', value: Math.round(lastPower), unit: 'W' },
          { key: 'cadence', value: Math.round(lastCad), unit: 'rpm' },
          { key: 'laatste', value: laatsteVoltooideStap(t), unit: 'W' },
          { key: 'hr', value: lastHr, unit: 'bpm' },
          { key: 'speed', value: lastSpeed, unit: 'km/u' },
          { key: 'verstreken', value: Math.round(t) },
          { key: 'resterend', value: Math.max(0, Math.round(DUUR_S - t)) },
          { key: '_done', value: eindBereikt ? 1 : 0 },     // de shell rondt af met reason 'finished'
        ] };
      },
      handle() {},
      pause() {},    // geen pauze in de FTP-test (shell-beleid)
      resume() {},
      stop(reason: StopReason): GameResult | null {
        fase = 'gestopt';
        // Alleen een normaal voltooide test levert een resultaat op. Afbreken en verlies: nooit.
        if (reason !== 'finished' || geenTrainer || !eindBereikt) return null;
        const stap = laatsteVoltooideStap(t);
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
