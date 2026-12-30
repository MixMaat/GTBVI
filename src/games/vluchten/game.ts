import type { ControlLeaseHandle, GameContext, GameInstance, GameMeta, GameModule, GameResult, HudModel, RenderContext, RideSample, StopReason } from '../../types/game';
import { bustedFrame } from '../../shared/busted-motion';
import { coastTraffic } from '../../shared/road-traffic';
import { MOEILIJKHEID, VLUCHTEN_CONFIG, type Moeilijkheid, type VluchtenMode } from './config';
import * as M from './model';
import { newTraffic, stepTraffic } from './traffic';
import { tekenVluchten } from './render';

interface Params { readonly mode: VluchtenMode; readonly moeilijkheid: Moeilijkheid; readonly ftp: number; readonly kg: number; readonly duur?: number }

const meta: GameMeta = {
  id: 'vluchten',
  title: 'Vluchten',
  icon: '🚨',
  description: 'Je hebt een winkel overvallen. Blijf uit handen van de politie!',
  category: 'training',
  order: 4,
  kind: 'offline',
  requires: { control: 'sim', audio: ['music', 'effects', 'siren'] },
  settings: {
    schema: [
      {key:'duur',label:'Speelduur',type:'choice',options:['5','10','15','20','Survival'],default:'10'},
      { key: 'mode', label: 'Trainerstand', type: 'choice', options: ['SIM-modus', 'ERG-modus'], default: 'SIM-modus' },
      { key: 'moeilijkheid', label: 'Moeilijkheid', type: 'choice', options: ['rustig', 'normaal', 'uitdagend'], default: 'normaal' },
    ],
  },
  hud: { fields: ['time', 'distance', 'gap', 'stars', 'power', 'cadence', 'speed'] },
  controls: [
    {action:'gear-1',label:'▼ G'}, {action:'gear+1',label:'▲ G'},
    { action: 'adrenaline', label: '🌬 ADRENALINE' },
    { action: 'rookbom', label: '💨 ROOKBOM' },
    { action: 'bekijk-resultaat', label: 'BEKIJK RESULTAAT' },
  ],
};

const tijd = (seconds: number): string => {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

function parseParams(value: unknown): Params {
  const p = (value ?? {}) as Record<string, unknown>;
  const mode: VluchtenMode = p.mode === 'ERG-modus' || p.mode === 'erg' ? 'erg' : 'sim';
  const moeilijkheid: Moeilijkheid = typeof p.moeilijkheid === 'string' && p.moeilijkheid in MOEILIJKHEID ? p.moeilijkheid as Moeilijkheid : 'normaal';
  return {
    mode,
    duur: [5,10,15,20].includes(Number(p.duur)) ? Number(p.duur)*60 : 0,
    moeilijkheid,
    ftp: typeof p.ftp === 'number' && p.ftp >= 50 && p.ftp <= 600 ? p.ftp : 200,
    kg: typeof p.kg === 'number' && p.kg >= 30 && p.kg <= 200 ? p.kg : 75,
  };
}

const vluchtenModule: GameModule = {
  meta,
  create(ctx: GameContext): GameInstance {
    let params = parseParams(undefined);
    let status = M.nieuweStatus();
    let traffic = newTraffic();
    let lease: ControlLeaseHandle | null = null;
    let phase: 'prepared' | 'running' | 'paused' | 'stopped' | 'disposed' = 'prepared';
    let startedAt = 0;
    let sendTimer = -Infinity;
    let lastTrainerValue = Number.NaN;
    let sampleTimer = 0;
    let samples: RideSample[] = [];
    let done = false;
    let bustedAwaitingConfirm = false;
    let escapeSeconds = 0;
    let bustedAt = 0;

    const sendTrainer = (force: boolean): void => {
      if (!lease?.active || phase !== 'running') return;
      if (!force && status.elapsed - sendTimer < VLUCHTEN_CONFIG.trainerCommandIntervalSeconds) return;
      const target = M.trainerInstelling(status, params);
      if (!force && Math.abs(target.value - lastTrainerValue) < 0.1) return;
      sendTimer = status.elapsed;
      lastTrainerValue = target.value;
      if (target.mode === 'erg') lease.setTargetPower(target.value);
      else lease.setSimulation(target.value);
    };

    return {
      prepare(p: unknown) { params = parseParams(p); phase = 'prepared'; },
      start(startAt: number) {
        status = M.nieuweStatus();
        traffic = newTraffic();
        samples = []; sampleTimer = 0; sendTimer = -Infinity; lastTrainerValue = Number.NaN; done = false; bustedAwaitingConfirm = false; escapeSeconds = 0; bustedAt = 0;
        startedAt = startAt;
        lease = ctx.device.requestControl(params.mode);
        if (!lease) {
          ctx.log('warn', 'Vluchten: geen trainerbesturing beschikbaar. Controleer de trainerverbinding.');
          phase = 'running';
          done = true;
          status.message = 'Trainerbesturing niet beschikbaar. Controleer de verbinding.';
          status.messageRemaining = 0;
          return;
        }
        phase = 'running';
        sendTrainer(true);
      },
      update(dt: number, frame) {
        if (phase !== 'running' || done) return;
        if (bustedAwaitingConfirm) { lease?.touch(); return; }
        if (status.fase === 'ontsnapt') {
          const endingDt = Math.max(0, Math.min(.5, dt));
          escapeSeconds = Math.min(5, escapeSeconds + endingDt);
          stepTraffic(traffic, endingDt, 0);
          lease?.touch();
          done = escapeSeconds >= 5;
          return;
        }
        const previousElapsed = status.elapsed, previousDistance = status.distanceM;
        const result = M.stap(status, dt, { power: frame.power, cadence: frame.cadence, speedKmh: frame.speed }, params);
        stepTraffic(traffic, status.elapsed - previousElapsed, (status.distanceM - previousDistance) * 5);
        for (const event of result.events) {
          if (event.kind === 'bericht') ctx.log('info', `[Vluchten] ${event.tekst}`);
          if (event.kind === 'ster') ctx.log('info', `[Vluchten] ${event.sterren} ster(ren)`);
        }
        if (result.done && status.fase === 'gepakt') { bustedAwaitingConfirm = true; bustedAt = ctx.clock.now(); }
        else if (result.done) { status.gradeOffset = 0; }
        lease?.touch();
        sendTrainer(result.done);
        sampleTimer += dt;
        if (sampleTimer >= VLUCHTEN_CONFIG.sampleIntervalSeconds) {
          sampleTimer %= VLUCHTEN_CONFIG.sampleIntervalSeconds;
          samples.push({
            t: Math.round(status.elapsed * 1000), power: frame.power, cadence: frame.cadence,
            speedKmh: status.playerSpeedKmh, heartRate: null,
            gradePct: M.trainerInstelling(status, params).mode === 'sim' ? M.trainerInstelling(status, params).value : 0,
            distanceM: status.distanceM,
          });
        }
      },
      render(rc: RenderContext) {
        if (status.fase === 'gepakt') {
          const t=Math.max(0,(ctx.clock.now()-bustedAt)/1000), coast=bustedFrame(t).coast;
          const d=status.playerSpeedKmh/3.6*coast;
          tekenVluchten(rc,{...status,elapsed:status.elapsed+coast,distanceM:status.distanceM+d},false,coastTraffic(traffic.cars,coast,d*5),0,false,params.duur??0,t);
        } else tekenVluchten(rc, status, phase !== 'running' && phase !== 'paused', traffic.cars, escapeSeconds / 5, false, params.duur ?? 0);
      },
      hud(): HudModel {
        return { fields: [
          { key: 'time', value: tijd(status.elapsed) },
          { key: 'achtervolging', value: tijd(status.chaseElapsed) },
          { key: 'resterend', value: params.duur ? tijd(Math.ceil(params.duur - status.chaseElapsed)) : 'Survival' },
          { key: 'distance', value: (status.distanceM / 1000).toFixed(2), unit: 'km' },
          { key: 'gap', value: Math.round(status.gapM), unit: 'm' },
          { key: '_gapTrend', value: status.gapTrend },
          { key: '_bustedReady', value: bustedAwaitingConfirm ? 1 : 0 },
          { key: '_escaped', value: status.fase === 'ontsnapt' ? 1 : 0 },
          { key: 'stars', value: status.fase === 'ontsnapt' ? 0 : status.stars, unit: '/ 6' },
          { key: 'power', value: Math.round(status.power), unit: 'W' },
          { key: 'cadence', value: Math.round(status.cadence), unit: 'rpm' },
          { key: 'speed', value: status.playerSpeedKmh.toFixed(1), unit: 'km/u' },
          { key: 'politiesnelheid', value: status.fase === 'achtervolging' ? status.policeSpeedKmh.toFixed(1) : '—', unit: 'km/u' },
          { key: 'pctFtp', value: Math.round(status.power / params.ftp * 100), unit: '%' },
          ...(params.mode === 'erg' ? [{ key: 'doelvermogen', value: M.trainerInstelling(status, params).value, unit: 'W' }] : []),
          {key:'_gear',value:params.mode==='sim'?status.gear:'ERG'},
          {key:'politie energie',value:Math.round(status.policeEnergy),unit:'%'},
          {key:'afkoeling',value:Math.ceil(status.cooldown),unit:'s'},
          { key: '_energy', value: Math.round(status.energy), unit: '%' },
          { key: '_bericht', value: status.message },
          { key: '_polNear', value: M.achtervolgingsIntensiteit(status) },
          { key: '_stars', value: status.fase === 'ontsnapt' ? 0 : status.stars },
          { key: '_chaseElapsed', value: status.chaseElapsed },
          { key: '_gapExact', value: status.gapM },
          { key: '_intensity', value: Math.min(1, 0.2 + status.power / Math.max(1, params.ftp) * 0.45 + status.policeNear * 0.35) },
          {key:'_powerReady',value:status.fase==='achtervolging' && status.energy>=50 && status.cooldown===0 && !status.activeEffects.some(e=>e.id==='adrenaline'||e.id==='rookbom')?1:0},
          { key: '_effectSerial', value: status.effectSerial },
          { key: '_effectName', value: status.lastEffect },
          { key: '_done', value: done ? 1 : 0 },
        ] };
      },
      handle(action: string) {
        if (action === 'bekijk-resultaat' && phase === 'running' && bustedAwaitingConfirm) { done = true; bustedAwaitingConfirm = false; return; }
        if (phase !== 'running' || bustedAwaitingConfirm || status.fase === 'ontsnapt') return;
        if (action === 'gear-1' || action === 'gear+1') { if(params.mode==='sim') status.gear=Math.max(1,Math.min(24,status.gear+(action==='gear+1'?1:-1))); return; }
        if (action === 'adrenaline') {
          if (!M.activeerHulpmiddel(status, 'adrenaline')) ctx.log('info', 'Adrenaline niet beschikbaar: onvoldoende energie of een ander hulpmiddel is actief.');
          else ctx.log('info', 'Adrenaline geactiveerd.');
        } else if (action === 'rookbom') {
          if (!M.activeerHulpmiddel(status, 'rookbom')) ctx.log('info', 'Rookbom niet beschikbaar: onvoldoende energie of een ander hulpmiddel is actief.');
          else ctx.log('info', 'Rookbom geactiveerd.');
        }
      },
      pause() { if (phase === 'running') phase = 'paused'; },
      resume() {
        if (phase !== 'paused') return;
        lease = lease?.active ? lease : ctx.device.requestControl(params.mode);
        if (!lease) {
          ctx.log('warn', 'Vluchten kan niet hervatten: trainerbesturing niet beschikbaar.');
          done = true; phase = 'running'; status.message = 'Trainerbesturing niet beschikbaar.';
          return;
        }
        phase = 'running'; sendTrainer(true);
      },
      partialResult(): GameResult {
        return { gameId: 'vluchten', startedAt, durationS: status.elapsed, partial: true, samples,
          metrics: [{ name: 'afstand', value: status.distanceM / 1000, unit: 'km' },
            { name: 'achtervolging', value: status.chaseElapsed, unit: 's' },
            { name: 'sterren', value: status.maxStars, unit: 'maximaal' },
            { name: 'voorlopige score', value: Math.round(status.score), unit: 'pt' },
            { name: 'spelvariant', value: params.duur ?? 0, unit: params.duur ? `${params.duur/60} min` : 'Survival' },
            { name: 'moeilijkheid', value: 0, unit: params.moeilijkheid }] };
      },
      stop(reason: StopReason): GameResult | null {
        phase = 'stopped';
        if (reason !== 'finished' || !done || (status.fase !== 'gepakt' && status.fase !== 'ontsnapt')) return null;
        return {
          gameId: 'vluchten', startedAt, durationS: status.elapsed,
          metrics: [
            { name: 'uitkomst', value: 1, unit: status.fase === 'ontsnapt' ? 'ESCAPED' : 'BUSTED' },
            { name: 'afstand', value: status.distanceM / 1000, unit: 'km' },
            { name: 'voorsprong', value: status.gapM, unit: 'm' },
            { name: 'sterren', value: status.maxStars, unit: 'maximaal' },
            { name: 'score', value: Math.round(status.score), unit: 'pt' },
            { name: 'maximaal vermogen', value: status.maxPower, unit: 'W' },
            { name: 'spelvariant', value: params.duur ?? 0, unit: params.duur ? `${params.duur/60} min` : 'Survival' },
            { name: 'moeilijkheid', value: 0, unit: params.moeilijkheid },
            { name: 'gemiddeld vermogen', value: status.powerSum / Math.max(status.elapsed, 0.001), unit: 'W' },
            { name: 'gemiddelde cadans', value: status.cadenceSum / Math.max(status.elapsed, 0.001), unit: 'rpm' },
            { name: 'power-ups ingezet', value: status.usedPowerUps, unit: '' },
            { name: 'resterende energie', value: status.energy, unit: '%' },
          ],
          samples,
        };
      },
      dispose() {
        if (phase === 'disposed') return;
        lease?.release(); lease = null; phase = 'disposed';
      },
    };
  },
};

export default vluchtenModule;
