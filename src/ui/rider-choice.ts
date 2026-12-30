export const riderIds = ['player', 'maya', 'axel', 'dante', 'kai', 'luna', 'sofia', 'victor', 'fugitive', 'psv-male', 'psv-female', 'az-female'] as const;
export type RiderId = typeof riderIds[number];
export function riderId(value: unknown, fallback: RiderId = "player"): RiderId { return riderIds.includes(value as RiderId) ? value as RiderId : fallback; }
const sheets = {
  player: new URL('../assets/sprites/cyclist-player-pedals.webp', import.meta.url).href,
  maya: new URL('../assets/sprites/cyclist-maya-pedals.webp', import.meta.url).href,
  axel: new URL('../assets/sprites/cyclist-axel-pedals.webp', import.meta.url).href,
  dante: new URL('../assets/sprites/cyclist-dante-pedals.webp', import.meta.url).href,
  kai: new URL('../assets/sprites/cyclist-kai-pedals.webp', import.meta.url).href,
  luna: new URL('../assets/sprites/cyclist-luna-pedals.webp', import.meta.url).href,
  sofia: new URL('../assets/sprites/cyclist-sofia-pedals.webp', import.meta.url).href,
  victor: new URL('../assets/sprites/cyclist-victor-pedals.webp', import.meta.url).href,
  'psv-male': new URL('../assets/sprites/cyclist-psv-male-pedals.webp', import.meta.url).href,
  'psv-female': new URL('../assets/sprites/cyclist-psv-female-pedals.webp', import.meta.url).href,
  'az-female': new URL('../assets/sprites/cyclist-az-female-pedals.webp', import.meta.url).href,
  fugitive: new URL('../assets/sprites/cyclist-fugitive-pedals.webp', import.meta.url).href,
};
export function riderLabel(id: RiderId): string {
  return id === 'player' ? 'Wielrenner' : id === 'fugitive' ? 'Vluchter' : id === 'psv-male' ? 'PSV-wielrenner' : id === 'psv-female' ? 'PSV-wielrenster' : id === 'az-female' ? 'AZ-wielrenster' : id.charAt(0).toUpperCase() + id.slice(1);
}
export function riderSheet(value: unknown): string { return sheets[riderId(value)]; }
export function riderBadge(value: unknown): HTMLElement { const e=document.createElement("span"); e.style.cssText="display:inline-block;width:48px;height:48px;flex:none;background-size:400% 200%;background-position:0 0;background-repeat:no-repeat;vertical-align:middle"; e.style.backgroundImage=`url(${riderSheet(value)})`; e.setAttribute("aria-hidden","true"); return e; }
