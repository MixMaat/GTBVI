// Single source of truth for selectable riders, labels and bundled assets.
// Add new riders here, using literal Vite asset URLs; never build URLs from
// remotely supplied identifiers. Police sprites remain role-only in sprites.ts.
const riderRegistry = {
  player: { label: 'Wielrenner', sheet: new URL('../assets/sprites/cyclist-player-pedals.webp', import.meta.url).href },
  maya: { label: 'Maya', sheet: new URL('../assets/sprites/cyclist-maya-pedals.webp', import.meta.url).href },
  axel: { label: 'Axel', sheet: new URL('../assets/sprites/cyclist-axel-pedals.webp', import.meta.url).href },
  dante: { label: 'Dante', sheet: new URL('../assets/sprites/cyclist-dante-pedals.webp', import.meta.url).href },
  kai: { label: 'Kai', sheet: new URL('../assets/sprites/cyclist-kai-pedals.webp', import.meta.url).href },
  luna: { label: 'Luna', sheet: new URL('../assets/sprites/cyclist-luna-pedals.webp', import.meta.url).href },
  sofia: { label: 'Sofia', sheet: new URL('../assets/sprites/cyclist-sofia-pedals.webp', import.meta.url).href },
  victor: { label: 'Victor', sheet: new URL('../assets/sprites/cyclist-victor-pedals.webp', import.meta.url).href },
  fugitive: { label: 'Vluchter', sheet: new URL('../assets/sprites/cyclist-fugitive-pedals.webp', import.meta.url).href },
  'psv-male': { label: 'PSV-wielrenner', sheet: new URL('../assets/sprites/cyclist-psv-male-pedals.webp', import.meta.url).href },
  'psv-female': { label: 'PSV-wielrenster', sheet: new URL('../assets/sprites/cyclist-psv-female-pedals.webp', import.meta.url).href },
  'az-female': { label: 'AZ-wielrenster', sheet: new URL('../assets/sprites/cyclist-az-female-pedals.webp', import.meta.url).href },
} as const;

export type RiderId = keyof typeof riderRegistry;
export const riderIds: readonly RiderId[] = Object.freeze(Object.keys(riderRegistry) as RiderId[]);
export const riderSheets: Readonly<Record<RiderId, string>> = Object.freeze(
  Object.fromEntries(riderIds.map(id => [id, riderRegistry[id].sheet])) as Record<RiderId, string>,
);

function isRegistered(value: unknown): value is RiderId {
  return typeof value === 'string' && Object.hasOwn(riderRegistry, value);
}

export function riderId(value: unknown, fallback: RiderId = 'player'): RiderId {
  return isRegistered(value) ? value : isRegistered(fallback) ? fallback : 'player';
}

// Legacy rooms without a choice historically show Maya as the rival.
// A supplied but unknown identifier must instead use the ordinary default.
export function sprintRivalRiderId(value: unknown): RiderId {
  return riderId(value, value === undefined || value === null || value === '' ? 'maya' : 'player');
}

export function riderLabel(id: RiderId): string { return riderRegistry[riderId(id)].label; }
export function riderSheet(value: unknown): string { return riderSheets[riderId(value)]; }
export function riderBadge(value: unknown): HTMLElement { const e=document.createElement("span"); e.style.cssText="display:inline-block;width:48px;height:48px;flex:none;background-size:400% 200%;background-position:0 0;background-repeat:no-repeat;vertical-align:middle"; e.style.backgroundImage=`url(${riderSheet(value)})`; e.setAttribute("aria-hidden","true"); return e; }
