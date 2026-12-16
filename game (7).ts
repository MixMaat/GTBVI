// FREE RIDE (offline). Migratie van v1.7.0. Alle spelregels staan in model.ts; dit bestand koppelt
// het model aan het lifecycle-contract. Geen Bluetooth, geen DOM, geen opslag hier.
import type { GameInstance, GameModule, GameContext, GameResult, HudModel, RenderContext, RideSample, FrameInput, ControlLeaseHandle } from '../../types/game';
import * as M from './model';

export interface FreeRideParams {
  readonly theme: M.Theme;
  readonly kg: number;
  readonly ftp: number;
}

const SEND_INTERVAL_S = 0.5;   // v1: helling naar de trainer elke 0,5 s
const SAMPLE_INTERVAL_S = 1;   // v1: meting elke seconde

function parseParams(p: unknown): FreeRideParams {
  const o = (p ?? {}) as Partial<FreeRideParams>;
  const theme = M.THEMES.some((t) => t.id === o.theme) ? (o.theme as M.Theme) : 'kust';
  const kg = typeof o.kg === 'number' && o.kg >= 30 && o.kg <= 200 ? o.kg : 75;   // v1-standaard
  const ftp = typeof o.ftp === 'number' && o.ftp > 0 ? o.ftp : 200;
  return { theme, kg, ftp };
}

export const freeRideModule: GameModule = {
  meta: {
    id: 'free-ride',
    title: 'Free Ride',
    icon: './icon-192.png',
    description: 'Geen doel en geen tijdlimiet. Kies een thema, rijd zo lang je wilt en let op de politie.',
    category: 'training',
    order: 10,
    kind: 'offline',
    requires: { control: 'sim' },
    settings: {
      schema: [
        { key: 'theme', label: 'Thema', type: 'choice', options: M.THEMES.map((t) => t.id), default: 'kust' },
      ],
    },
    hud: { fields: ['time', 'distance', 'speed', 'power', 'cadence', 'grade', 'heartRate'] },
    controls: [
      { action: 'grade-1', label: '▼ −1 %' },
      { action: 'grade+1', label: '▲ +1 %' },
      { action: 'gear-1', label: '▼ G' },
      { action: 'gear+1', label: '▲ G' },
    ],
  },

  create(ctx: GameContext): GameInstance {
    let params: FreeRideParams = parseParams(undefined);
    let phase: 'idle' | 'prepared' | 'running' | 'paused' | 'stopped' | 'disposed' = 'idle';
    let world = M.newWorld(Math.random);
    let stats = M.emptyStats();
    let gear = M.GEAR_DEFAULT;
    let grade = 0;
    let lease: ControlLeaseHandle | null = null;
    let sendT = -Infinity;
    let sampleAcc = 0;
    let samples: RideSample[] = [];
    let startedAt = 0;
    let elapsed = 0;
    let lastSpeed = 0;
    let lastFrame: FrameInput = { power: null, cadence: null, speed: null };

    const effGrade = () => M.clampGrade(grade + M.gearOffset(gear));

    function ensureLease(): void {
      if (lease?.active) return;
      lease = ctx.device.requestControl('sim');
      if (!lease) ctx.log('warn', 'geen trainerbesturing; rit gaat door op sensordata');
    }

    function sendGrade(force: boolean): void {
      if (!lease?.active) return;
      if (!force && elapsed - sendT < SEND_INTERVAL_S) return;
      sendT = elapsed;
      lease.setSimulation(effGrade());
    }

    return {
      prepare(p: unknown) {
        params = parseParams(p);
        phase = 'prepared';
      },

      start(startAt: number) {
        world = M.newWorld(Math.random);
        stats = M.emptyStats();
        gear = M.GEAR_DEFAULT;
        grade = 0;
        samples = [];
        sampleAcc = 0;
        elapsed = 0;
        sendT = -Infinity;
        startedAt = startAt;
        ensureLease();
        sendGrade(true);
        phase = 'running';
      },

      update(dt: number, frame: FrameInput) {
        if (phase !== 'running') return;
        lastFrame = frame;
        elapsed += dt;
        const input: M.RiderInput = {
          power: frame.power, cadence: frame.cadence, speedKmh: frame.speed, kg: params.kg,
          hr: frame.heartRate ?? null,
        };
        const v = M.riderSpeed(input, effGrade());
        lastSpeed = v;
        M.stepWorld(world, dt, v, Math.random);
        M.accumulate(stats, dt, v, input, grade);
        sampleAcc += dt;
        if (sampleAcc >= SAMPLE_INTERVAL_S) {
          sampleAcc = 0;
          samples.push({
            t: Math.round(elapsed * 1000), power: frame.power, cadence: frame.cadence,
            speedKmh: v * 3.6, heartRate: frame.heartRate ?? null, gradePct: grade, distanceM: world.x,
          });
        }
        lease?.touch();
        sendGrade(false);
      },

      render(rc: RenderContext) {
        drawScene(rc, params.theme, world, lastSpeed, grade);
      },

      hud(): HudModel {
        const sp = lastSpeed * 3.6;
        const p = lastFrame.power ?? 0;
        const fields: HudModel['fields'] = [
          { key: 'time', value: M.clock(elapsed) },
          { key: 'distance', value: (world.x / 1000).toFixed(2), unit: 'km' },
          { key: 'speed', value: sp.toFixed(1), unit: 'km/u' },
          { key: 'power', value: Math.round(p), unit: 'W' },
          { key: 'pctFtp', value: Math.round((p / params.ftp) * 100), unit: '% FTP' },
          { key: 'cadence', value: lastFrame.cadence === null ? null : Math.round(lastFrame.cadence), unit: 'rpm' },
          { key: 'grade', value: `${grade > 0 ? '+' : ''}${grade}`, unit: '%' },
          { key: 'gear', value: gear, unit: 'G' },
          { key: 'avgPower', value: Math.round(M.avg(stats.sumPower, stats.powerSeconds)), unit: 'W' },
          { key: 'maxPower', value: Math.round(stats.maxPower), unit: 'W' },
          { key: 'kj', value: Math.round(stats.kilojoules), unit: 'kJ' },
          { key: 'wkg', value: (p / params.kg).toFixed(2), unit: 'W/kg' },
          { key: 'heartRate', value: lastFrame.heartRate ?? null, unit: 'bpm' },
          // Intern kanaal (sleutel begint met "_"): wordt NIET getoond, alleen gebruikt voor de politiesirene.
          { key: '_polNear', value: Math.round(world.polNear * 1000) / 1000 },
        ];
        return { fields };
      },

      handle(action: string) {
        if (phase !== 'running' && phase !== 'paused') return;
        if (action === 'grade+1') grade = M.clampGrade(grade + 1);
        else if (action === 'grade-1') grade = M.clampGrade(grade - 1);
        else if (action === 'gear+1') gear = M.clampGear(gear + 1);
        else if (action === 'gear-1') gear = M.clampGear(gear - 1);
        else return;
        sendGrade(true);
      },

      pause() {
        if (phase !== 'running') return;
        phase = 'paused';
      },

      resume() {
        if (phase !== 'paused') return;
        ensureLease();          // na herverbinden: besturing opnieuw aanvragen
        sendGrade(true);
        phase = 'running';
      },

      stop(): GameResult | null {
        if (phase === 'disposed') return null;
        phase = 'stopped';
        return {
          gameId: 'free-ride',
          startedAt,
          durationS: elapsed,
          metrics: [
            { name: 'duur', value: elapsed, unit: 's' },
            { name: 'afstand', value: stats.distanceM / 1000, unit: 'km' },
            { name: 'gem. snelheid', value: stats.seconds > 0 ? (stats.distanceM / stats.seconds) * 3.6 : 0, unit: 'km/u' },
            { name: 'max snelheid', value: stats.maxSpeedKmh, unit: 'km/u' },
            { name: 'gem. vermogen', value: M.avg(stats.sumPower, stats.powerSeconds), unit: 'W' },
            { name: 'max vermogen', value: stats.maxPower, unit: 'W' },
            { name: 'gem. cadans', value: M.avg(stats.sumCad, stats.cadSeconds), unit: 'rpm' },
            { name: 'gem. hartslag', value: M.avg(stats.sumHr, stats.hrSeconds), unit: 'bpm' },
            { name: 'arbeid', value: stats.kilojoules, unit: 'kJ' },
            { name: 'max helling', value: stats.maxGrade, unit: '%' },
            { name: 'min helling', value: stats.minGrade, unit: '%' },
          ],
          samples,
        };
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

/** Tekent de weg, het landschap en de rijder. Alleen tekenen, geen spelstatus wijzigen. */
export function drawScene(rc: RenderContext, theme: M.Theme, world: M.WorldState, speedMs: number, grade: number): void {
  const th = themeColors(theme);
  const W = 360, H = 240, horizon = 120;
  rc.gradientRect?.(0, 0, W, horizon, [[0, th.sky[0]], [0.7, th.sky[1]], [1, th.sky[2]]]);
  rc.rect(0, horizon, W, H - horizon, th.ground);
  // weg in perspectief
  rc.polygon?.([[150, horizon], [210, horizon], [W * 0.95, H], [W * 0.05, H]], th.road);
  // rijstrookmarkeringen, scrollen mee met de afstand
  const offset = (world.x * 40) % 40;
  for (let y = horizon + 10 - offset; y < H; y += 40) {
    const t = (y - horizon) / (H - horizon);
    const xc = 180;
    rc.rect(Math.round(xc - 2 - t * 4), Math.round(y), Math.max(2, Math.round(4 + t * 8)), Math.max(2, Math.round(10 + t * 14)), th.dash);
  }
  // verkeer en politie op de weg
  for (const e of world.entities) {
    const ahead = e.s - world.x;
    if (Math.abs(ahead) > 170) continue;
    const t = Math.min(1, Math.max(0, (170 - ahead) / 340));
    const y = horizon + 30 + t * (H - horizon - 60);
    const x = 180 + (e.opp ? -1 : 1) * (20 + t * 40) * (ahead >= 0 ? 1 : -1);
    if (rc.emoji) rc.emoji(e.e, x, y, 14 + t * 18);
    else rc.text(e.e, x, y);
  }
  // politielichten bij nabijheid
  if (world.polNear > 0.05) {
    rc.circle(W / 2, H - 20, 6 + world.polNear * 10, world.polNear > 0.5 ? '#ff2e57' : '#3d8bff');
  }
  // de rijder, altijd in het midden
  if (rc.emoji) rc.emoji('🚴', W / 2, H - 30, 40);
  else rc.text('🚴', W / 2, H - 30);
  void speedMs; void grade;
}

export function themeColors(t: M.Theme): { sky: [string, string, string]; ground: string; road: string; dash: string } {
  switch (t) {
    case 'berg': return { sky: ['#140c2e', '#4a2a6b', '#ff8a5b'], ground: '#26183b', road: '#2a2630', dash: '#ffffff' };
    case 'woestijn': return { sky: ['#3a1a2a', '#ff7a3d', '#ffd27a'], ground: '#a0522d', road: '#4a3a2e', dash: '#ffe066' };
    case 'nacht': return { sky: ['#02030a', '#0b0f2a', '#1a2a5a'], ground: '#05060f', road: '#0e1020', dash: '#00e5ff' };
    default: return { sky: ['#0a0016', '#3a0f4f', '#ff5fa2'], ground: '#0b3b66', road: '#1b1426', dash: '#ffe066' };
  }
}

export default freeRideModule;
