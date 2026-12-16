// Muziektracks en radionamen, letterlijk overgenomen uit GTBVI v1.7.0 (regels 665-684).
// Niet handmatig aanpassen: wijzigingen alleen na vergelijking met de broncode van v1.
export type Style = 'house' | 'lofi' | 'half' | 'trop' | 'amb' | 'rock' | 'pop';
export interface Track {
  readonly s: Style;
  readonly base: number;     // BPM-basis
  readonly range: number;    // BPM-bereik bij intensiteit
  readonly ch: readonly (readonly [number, number, number])[];   // akkoorden per 4 maten
  readonly root: readonly [number, number, number, number];      // baslijn per maat
}
export const TRACKS: readonly Track[] = [
  {s:'house',base:110,range:22,ch:[[220,261.6,329.6],[174.6,220,261.6],[130.8,164.8,196],[196,246.9,293.7]],root:[55,43.65,32.7,49]},
  {s:'house',base:122,range:18,ch:[[164.8,196,246.9],[146.8,174.6,220],[130.8,164.8,196],[123.5,155.6,185]],root:[41.2,36.7,32.7,30.9]},
  {s:'house',base:104,range:26,ch:[[196,246.9,293.7],[155.6,196,233.1],[116.5,146.8,174.6],[174.6,220,261.6]],root:[49,38.9,58.3,43.65]},
  {s:'house',base:100,range:20,ch:[[185,233.1,277.2],[164.8,207.7,246.9],[155.6,196,233.1],[138.6,174.6,207.7]],root:[46.2,41.2,38.9,34.6]},
  {s:'house',base:124,range:16,ch:[[261.6,329.6,392],[220,277.2,329.6],[196,246.9,293.7],[233.1,293.7,349.2]],root:[65.4,55,49,58.3]},
  {s:'house',base:112,range:24,ch:[[207.7,261.6,311.1],[174.6,220,261.6],[155.6,196,233.1],[196,246.9,293.7]],root:[51.9,43.65,38.9,49]},
  {s:'house',base:118,range:14,ch:[[233.1,293.7,349.2],[196,246.9,293.7],[174.6,220,261.6],[207.7,261.6,311.1]],root:[58.3,49,43.65,51.9]},
  {s:'lofi',base:84,range:10,ch:[[277.2,349.2,415.3],[207.7,261.6,311.1],[155.6,196,233.1],[233.1,293.7,349.2]],root:[69.3,51.9,38.9,58.3]},
  {s:'half',base:136,range:10,ch:[[138.6,164.8,207.7],[123.5,155.6,185],[110,138.6,164.8],[116.5,146.8,174.6]],root:[34.6,30.9,27.5,29.1]},
  {s:'trop',base:108,range:16,ch:[[146.8,185,220],[196,246.9,293.7],[164.8,207.7,246.9],[146.8,185,220]],root:[36.7,49,41.2,36.7]},
  {s:'amb',base:88,range:12,ch:[[146.8,174.6,220],[130.8,164.8,196],[116.5,146.8,174.6],[130.8,164.8,196]],root:[36.7,32.7,29.1,32.7]},
  {s:'house',base:128,range:16,ch:[[220,277.2,329.6],[196,246.9,293.7],[246.9,311.1,370],[233.1,293.7,349.2]],root:[55,49,61.7,58.3]},
  {s:'half',base:100,range:12,ch:[[155.6,196,233.1],[138.6,174.6,207.7],[174.6,220,261.6],[116.5,146.8,174.6]],root:[38.9,34.6,43.65,29.1]},
  {s:'rock',base:118,range:12,ch:[[82.4,82.4,82.4],[73.4,73.4,73.4],[65.4,65.4,65.4],[61.7,61.7,61.7]],root:[82.4,73.4,65.4,61.7]},
  {s:'rock',base:140,range:14,ch:[[110,110,110],[98,98,98],[87.3,87.3,87.3],[98,98,98]],root:[110,98,87.3,98]},
  {s:'pop',base:110,range:12,ch:[[261.6,329.6,392],[220,277.2,329.6],[174.6,220,261.6],[196,246.9,293.7]],root:[130.8,110,87.3,98]},
  {s:'pop',base:124,range:12,ch:[[293.7,370,440],[246.9,311.1,370],[220,277.2,329.6],[261.6,329.6,392]],root:[146.8,123.5,110,130.8]},
];

export const RADIO_NAMES: readonly string[] = ['Radio Neon FM','Turbo 98.4','Lofi Lounge FM','Nachtlicht Radio','Half-Time Stad FM','Sunset Beat 101','Tropical Wave FM','Palmen Radio 96','Dreamscape FM','Stille Nacht Radio','Rock Kanaal 101.7','Garage Rock FM','Pop Plaza 104','Chart Factory FM','Cruise Control Radio','Vice Groove FM','Electric Dusk 99'];
