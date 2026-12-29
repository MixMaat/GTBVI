// Datamodel voor ROUTE RIJDEN. Alleen gegevens; geen spelgedrag.
// Regel: ontbrekende gegevens blijven null. Er wordt niets geschat zonder dat ascentBron dat aangeeft.

export type RouteBron = 'standaard' | 'gpx';
/** 'gemeten' = uit de hoogtegegevens van een GPX; 'routeprofiel' = geschat uit de segmenthellingen van een standaardroute. */
export type AscentBron = 'gemeten' | 'routeprofiel';

export interface RouteProfile {
  /** afstand in meter vanaf de start, oplopend */
  readonly d: readonly number[];
  /** hoogte in meter bij elke afstand */
  readonly e: readonly number[];
}

export interface RouteDef {
  readonly id: string;
  readonly description?: string;
  readonly preferredEnvironment?: string;
  readonly segmentNames?: readonly string[];
  readonly name: string;
  readonly bron: RouteBron;
  readonly fileName: string | null;
  readonly distanceM: number;
  readonly ascentM: number | null;
  readonly descentM: number | null;
  readonly ascentBron: AscentBron | null;
  readonly maxGradePct: number | null;
  readonly profile: RouteProfile | null;
  /** route-coördinaten (lat, lon), elke 25 m; null als er geen coördinaten zijn */
  readonly geo: ReadonlyArray<readonly [number, number]> | null;
  /** uitleg voor de gebruiker als hoogtegegevens ontbreken; anders null */
  readonly hoogteNotitie: string | null;
}
