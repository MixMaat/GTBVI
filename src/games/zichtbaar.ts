// Allowlist van zichtbare spellen (fase 2A, Sprint 8 toegevoegd in fase 2B). Alleen deze id's verschijnen in het spelmenu. Free Ride blijft in de code maar is niet zichtbaar in het menu.
// Modules die niet op de lijst staan worden niet geregistreerd. ROUTE RIJDEN staat bewust buiten de registry.
// Dit bestand staat in src/games/ maar niet in een spelmap, dus de glob van main.ts pikt het niet op.
export const ZICHTBARE_SPELLEN: readonly string[] = ['ftp-test', 'sprint8', 'vluchten', 'achtervolging', 'speed'];

/** Filtert een glob-resultaat ('./games/<id>/game.ts' → module) op de allowlist. */
export function filterZichtbaar<T>(modules: Record<string, T>): Record<string, T> {
  const uit: Record<string, T> = {};
  for (const [pad, mod] of Object.entries(modules)) {
    const delen = pad.split('/');
    if (delen[delen.length - 1] !== 'game.ts') continue;
    const id = delen[delen.length - 2] ?? '';
    if (ZICHTBARE_SPELLEN.includes(id)) uit[pad] = mod;
  }
  return uit;
}
