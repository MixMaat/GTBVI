// ROUTE RIJDEN – de ritlogica als spelmodule (Fase C). Geen wegscène; het beeld (profiel, kaart) staat
// in de UI-laag. Deze module is NIET geregistreerd in het spelregister: alleen de route-detailknop start hem.
// Interne kanalen (sleutel met "_"): worden niet getoond. _x = afstand (m), _total = routelengte (m),
// _done = 1 als de route is uitgereden, _geenHoogte = 1 als de route geen hoogteprofiel heeft.
import type { GameContext, GameInstance, GameMeta, GameModule, GameResult, FrameInput, HudModel, RideSample, ControlLeaseHandle, RenderContext, StopReason } from '../../types/game';
import type { RouteDef } from './types';
import { klimSpeed, versnellingOffset, begrensSim, filterHelling, routeHellingOp, SIM_VERZEND_INTERVAL_S, VERSNELLING_STANDAARD, VERSNELLING_MIN, VERSNELLING_MAX, SIM_MAX, SIM_MIN } from './ritmodel';

interface RouteParams { kg: number; ftp: number }
const SAMPLE_INTERVAL_S = 1;

const clock = (s: number) => {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = Math.floor(s % 60);
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
};

export function createRouteRideModule(route: RouteDef): GameModule {
  const meta: GameMeta = {
    id: 'route-ride',
    title: route.name,
    icon: '🗺️',
    description: 'Rijd de route met de trainer.',
    category: 'training',
    order: 0,
    kind: 'offline' as GameMeta['kind'],
    requires: { control: 'sim' },
    controls: [
      { action: 'gear-1', label: '▼ G' },
      { action: 'gear+1', label: '▲ G' },
    ],
  };

  return {
    meta,
    create(ctx: GameContext): GameInstance {
      let params: RouteParams = { kg: 75, ftp: 200 };
      let phase: 'idle' | 'prepared' | 'running' | 'paused' | 'stopped' | 'disposed' = 'idle';
      let x = 0;                       // afgelegde afstand op de route (m)
      let helling = 0;                 // gefilterde routehelling (%), zonder versnelling
      let gear = VERSNELLING_STANDAARD;
      let lease: ControlLeaseHandle | null = null;
      let sendT = -Infinity;
      let elapsed = 0, sampleAcc = 0, startedAt = 0;
      let samples: RideSample[] = [];
      let lastFrame: FrameInput = { power: null, cadence: null, speed: null };
      let lastSpeedMs = 0;
      let geenHoogte = route.profile === null;
      const st = { distanceM: 0, seconds: 0, sumSpeed: 0, maxSpeedKmh: 0, sumPower: 0, powerS: 0, maxPower: 0,
        kj: 0, sumCad: 0, cadS: 0, sumHr: 0, hrS: 0, maxG: -Infinity, minG: Infinity, begrensdS: 0 };

      const totaal = route.distanceM;
      const effectief = () => helling + versnellingOffset(gear);

      function ensureLease(): void {
        if (lease?.active) return;
        lease = ctx.device.requestControl('sim');
        if (!lease) ctx.log('warn', 'geen trainerbesturing; rit gaat door op sensordata');
      }
      function stuurHelling(force: boolean): void {
        if (!lease?.active) return;
        if (!force && elapsed - sendT < SIM_VERZEND_INTERVAL_S) return;
        sendT = elapsed;
        lease.setSimulation(begrensSim(effectief()));
      }

      return {
        prepare(p: unknown) {
          const o = (p ?? {}) as Partial<RouteParams>;
          params = { kg: o.kg ?? 75, ftp: o.ftp ?? 200 };
          phase = 'prepared';
        },
        start(startAt: number) {
          x = 0; helling = 0; gear = VERSNELLING_STANDAARD; elapsed = 0; sampleAcc = 0; samples = [];
          sendT = -Infinity; startedAt = startAt; lastSpeedMs = 0;
          Object.assign(st, { distanceM: 0, seconds: 0, sumSpeed: 0, maxSpeedKmh: 0, sumPower: 0, powerS: 0, maxPower: 0,
            kj: 0, sumCad: 0, cadS: 0, sumHr: 0, hrS: 0, maxG: -Infinity, minG: Infinity, begrensdS: 0 });
          ensureLease();
          stuurHelling(true);
          phase = 'running';
        },
        update(dt: number, frame: FrameInput) {
          if (phase !== 'running') return;
          lastFrame = frame;
          elapsed += dt;
          // Helling: routehelling op de huidige positie, gefilterd. Geen route-profiel = vlak (0 %), gemarkeerd.
          const doel = routeHellingOp(route, x);
          geenHoogte = doel === null;
          helling = filterHelling(helling, doel ?? 0, dt);
          const v = klimSpeed({ speedKmh: frame.speed, power: frame.power, cadence: frame.cadence, kg: params.kg }, helling);
          lastSpeedMs = v;
          x = Math.min(totaal, x + v * dt);

          // Statistieken
          const p = frame.power ?? 0;
          st.distanceM = x;
          st.seconds += dt;
          st.sumSpeed += v * dt;
          st.maxSpeedKmh = Math.max(st.maxSpeedKmh, v * 3.6);
          if (frame.power !== null) { st.sumPower += p * dt; st.powerS += dt; st.kj += (p * dt) / 1000; }
          st.maxPower = Math.max(st.maxPower, p);
          if (frame.cadence !== null) { st.sumCad += frame.cadence * dt; st.cadS += dt; }
          if (frame.heartRate != null) { st.sumHr += frame.heartRate * dt; st.hrS += dt; }
          st.maxG = Math.max(st.maxG, helling);
          st.minG = Math.min(st.minG, helling);
          if (effectief() > SIM_MAX || effectief() < SIM_MIN) st.begrensdS += dt;

          sampleAcc += dt;
          if (sampleAcc >= SAMPLE_INTERVAL_S) {
            sampleAcc = 0;
            samples.push({
              t: Math.round(elapsed * 1000), power: frame.power, cadence: frame.cadence,
              speedKmh: v * 3.6, heartRate: frame.heartRate ?? null, gradePct: helling, distanceM: x,
            });
          }
          lease?.touch();
          stuurHelling(false);
        },
        render(_rc: RenderContext) {
          // Geen tekening in de spelmodule: het beeld van ROUTE RIJDEN (profiel, kaart) staat in de UI-laag.
        },
        hud(): HudModel {
          const p = lastFrame.power ?? 0;
          const sp = lastSpeedMs * 3.6;
          const fields: HudModel['fields'] = [
            { key: 'time', value: clock(elapsed) },
            { key: 'distance', value: (x / 1000).toFixed(2), unit: 'km' },
            { key: 'speed', value: sp.toFixed(1), unit: 'km/u' },
            { key: 'power', value: Math.round(p), unit: 'W' },
            { key: 'pctFtp', value: Math.round((p / params.ftp) * 100), unit: '% FTP' },
            { key: 'cadence', value: lastFrame.cadence === null ? null : Math.round(lastFrame.cadence), unit: 'rpm' },
            { key: 'grade', value: `${helling > 0 ? '+' : ''}${helling.toFixed(1)}`, unit: '%' },
            { key: 'gear', value: gear, unit: 'G' },
            { key: 'avgPower', value: st.powerS > 0 ? Math.round(st.sumPower / st.powerS) : 0, unit: 'W' },
            { key: 'maxPower', value: Math.round(st.maxPower), unit: 'W' },
            { key: 'kj', value: Math.round(st.kj), unit: 'kJ' },
            { key: 'wkg', value: (p / params.kg).toFixed(2), unit: 'W/kg' },
            { key: 'heartRate', value: lastFrame.heartRate ?? null, unit: 'bpm' },
            { key: '_rideElapsed', value: elapsed },
            { key: '_x', value: Math.round(x) },
            { key: '_total', value: Math.round(totaal) },
            { key: '_done', value: x >= totaal ? 1 : 0 },
            { key: '_geenHoogte', value: geenHoogte ? 1 : 0 },
          ];
          return { fields };
        },
        handle(action: string) {
          if (phase !== 'running' && phase !== 'paused') return;
          if (action === 'gear+1') gear = Math.min(VERSNELLING_MAX, gear + 1);
          else if (action === 'gear-1') gear = Math.max(VERSNELLING_MIN, gear - 1);
          else return;
          stuurHelling(true);
        },
        pause() { if (phase === 'running') phase = 'paused'; },
        resume() {
          if (phase !== 'paused') return;
          ensureLease();
          stuurHelling(true);
          phase = 'running';
        },
        stop(_reason: StopReason): GameResult | null {
          if (phase === 'disposed') return null;
          phase = 'stopped';
          const metrics: { name: string; value: number; unit: string }[] = [
            { name: 'duur', value: elapsed, unit: 's' },
            { name: 'afstand', value: st.distanceM / 1000, unit: 'km' },
            { name: 'voortgang', value: Math.min(100, 100 * st.distanceM / Math.max(1, route.distanceM)), unit: '%' },
            { name: 'gem. snelheid', value: st.seconds > 0 ? (st.distanceM / st.seconds) * 3.6 : 0, unit: 'km/u' },
            { name: 'max snelheid', value: st.maxSpeedKmh, unit: 'km/u' },
            { name: 'gem. vermogen', value: st.powerS > 0 ? st.sumPower / st.powerS : 0, unit: 'W' },
            { name: 'max vermogen', value: st.maxPower, unit: 'W' },
            { name: 'gem. cadans', value: st.cadS > 0 ? st.sumCad / st.cadS : 0, unit: 'rpm' },
            { name: 'gem. hartslag', value: st.hrS > 0 ? st.sumHr / st.hrS : 0, unit: 'bpm' },
            { name: 'arbeid', value: st.kj, unit: 'kJ' },
            { name: 'max helling', value: st.maxG === -Infinity ? 0 : st.maxG, unit: '%' },
            { name: 'min helling', value: st.minG === Infinity ? 0 : st.minG, unit: '%' },
            { name: 'helling begrensd', value: st.begrensdS, unit: 's' },
          ];
          if (route.profile && route.profile.d.length > 1) {
            let climbed=0;
            for(let i=1;i<route.profile.d.length;i++){
              const a=route.profile.d[i-1]!,b=route.profile.d[i]!;
              if(a>=st.distanceM)break;
              if(b>a)climbed+=Math.max(0,route.profile.e[i]!-route.profile.e[i-1]!)*Math.min(1,(st.distanceM-a)/(b-a));
            }
            metrics.push({name:'gereden stijging (profiel)',value:climbed,unit:'m'});
          }
          if (route.ascentM !== null) metrics.push({ name: 'stijging (totale route)', value: route.ascentM, unit: 'm' });
          return { gameId: 'route-ride', startedAt, durationS: elapsed, metrics, samples };
        },
        dispose() {
          if (phase === 'disposed') return;
          lease?.release();
          lease = null;
          phase = 'disposed';
        },
      };
    },
  };
}
