// Gedeelde contracten voor spellen. Een spel importeert ALLEEN uit src/types/ (en ui/theme, later).

export type GameKind = 'offline' | 'online' | 'both';
export type GameCategory = 'training' | 'online' | 'instelling';
export type ControlMode = 'erg' | 'sim';
export type StopReason = 'user' | 'finished' | 'error' | 'disconnect' | 'unfinished';

export interface ChatPreset {
  readonly emoji: string;
  readonly text: string;
  readonly side: 'l' | 'r';
  readonly label: string;
}

export type SettingField =
  | { readonly key: string; readonly label: string; readonly type: 'number'; readonly min: number; readonly max: number; readonly default: number }
  | { readonly key: string; readonly label: string; readonly type: 'choice'; readonly options: readonly string[]; readonly default: string };

export interface GameMeta {
  readonly id: string;
  readonly title: string;
  readonly icon: string;
  readonly description: string;
  readonly category: GameCategory;
  readonly order: number;
  readonly kind: GameKind;
  readonly requires: {
    readonly control?: ControlMode;
    readonly multiplayer?: { readonly events: readonly string[]; readonly chatPresets: readonly ChatPreset[]; readonly minPlayers: 1 | 2 };
    readonly server?: { readonly actions: readonly string[] };
    readonly audio?: readonly ('music' | 'effects' | 'siren')[];
  };
  readonly settings?: { readonly schema: readonly SettingField[] };
  readonly hud?: { readonly fields: readonly string[] };
  /** Optioneel: knoppen die de shell tijdens het spel toont. */
  readonly controls?: readonly GameControl[];
}

export interface FrameInput {
  readonly power: number | null;
  readonly cadence: number | null;
  readonly speed: number | null;
  /** Hartslag (bpm). Optioneel: bestaande spellen negeren dit veld. */
  readonly heartRate?: number | null;
}

export interface HudField { readonly key: string; readonly value: number | string | null; readonly unit?: string }
export interface HudModel { readonly fields: readonly HudField[] }

export interface GameMetric { readonly name: string; readonly value: number; readonly unit: string }

export interface RideSample {
  readonly t: number;            // ms sinds start
  readonly power: number | null;
  readonly cadence: number | null;
  readonly speedKmh: number | null;
  readonly heartRate: number | null;
  readonly gradePct: number;
  readonly distanceM: number;
}

export interface GameResult {
  readonly gameId: string;
  readonly startedAt: number;
  readonly durationS: number;
  readonly metrics: readonly GameMetric[];
  /** Optioneel: tijdreeks van de rit (voor opslag en export). */
  readonly samples?: readonly RideSample[];
  readonly coachFeedback?: string;
  /** Onvolledige rit; nooit een geldig spelrecord of FTP. */
  readonly partial?: true;
}

/** Tekenprimitieven. Basis (text/circle/rect) gebruiken alle spellen; de rest is optioneel uitgebreid. */
export interface RenderContext {
  busted?(w:number,h:number,seconds:number,x:number,y:number):void;
  scenery?(w: number, h: number, roadTop: number, roadBottom: number, offset: number, crowd?: boolean): boolean;
  sprite?(id: import('../ui/sprites').SpriteId, x: number, bottom: number, height: number, left?: boolean, wheelAngle?: number, lightPhase?: number, independentWheelMotion?: boolean): boolean;
  text(value: string, x: number, y: number, size?: number, align?: CanvasTextAlign): void;
  circle(x: number, y: number, r: number, color: string): void;
  rect(x: number, y: number, w: number, h: number, color: string): void;
  /** Verticaal verloop (horizon, lucht). stops = [[0..1, kleur], ...]. */
  gradientRect?(x: number, y: number, w: number, h: number, stops: ReadonlyArray<readonly [number, string]>): void;
  polygon?(points: ReadonlyArray<readonly [number, number]>, color: string): void;
  line?(x1: number, y1: number, x2: number, y2: number, color: string, width: number): void;
  /** Emoji of tekst met grootte in pixels. */
  emoji?(value: string, x: number, y: number, size: number): void;
}

// Lifecycle-contract. Alleen de GameSession roept deze methoden aan.
/** Declaratieve knop die de shell toont (bv. helling +1 %). Spellen tekenen geen eigen knoppen. */
export interface GameControl {
  readonly action: string;
  readonly label: string;
}

export interface GameInstance {
  prepare(params: unknown): void;
  /** Optioneel: reageert op een knop uit meta.controls. */
  handle?(action: string): void;
  start(startAt: number): void;
  update(dt: number, frame: FrameInput): void;
  render(rc: RenderContext): void;
  hud(): HudModel;
  pause(): void;
  resume(): void;
  stop(reason: StopReason): GameResult | null;
  /** Momentopname van werkelijk gereden gegevens als stop() geen geldig eindresultaat geeft. */
  partialResult?(): GameResult;
  /**
   * VERPLICHT opruimen (opruimcontract, vastgesteld). Na dispose:
   * - de trainerbesturing is vrijgegeven (lease.release), en er gaat geen commando meer naar de trainer;
   * - alle eigen timers en weergave-objecten zijn opgeruimt;
   * - herhaald aanroepen is veilig (idempotent).
   * De contracttest (tests/contract/opruim-contract.test.ts) controleert dit voor elk spel.
   */
  dispose(): void;
}

export interface ControlLeaseHandle {
  setTargetPower(watts: number): void;
  setSimulation(gradePercent: number): void;
  touch(): void;
  release(): void;
  readonly active: boolean;
}

// Smalle context. Geen DOM, geen Bluetooth-verbinding openen/sluiten, geen andere spellen.
export interface GameContext {
  readonly gameId: string;
  readonly clock: { now(): number };
  readonly device: {
    snapshot(): FrameInput;
    requestControl(mode: ControlMode): ControlLeaseHandle | null;
  };
  readonly log: (level: 'info' | 'warn' | 'error', msg: string) => void;
}

export interface GameModule {
  readonly meta: GameMeta;
  create(ctx: GameContext): GameInstance;
}
