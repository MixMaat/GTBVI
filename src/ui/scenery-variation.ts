// A fixed, long street plan. Distances are visual pixels, not gameplay metres.
// No random calls, clocks or mutable state: revisiting a distance gives the same view.
export interface StreetTile { id: number; gapAfter?: number }
export interface StreetPlacement { id: number; x: number; width: number }
const buildings = [2, 3].map(id => ({ id }));
const props = [6, 9, 7, 10, 8].map(id => ({ id }));
// Keep the original sequence around the shop (both sides of distance zero).
export const streetBuildings: readonly StreetTile[] = [
  ...buildings, ...buildings,
  { id: 2 }, { id: 2, gapAfter: .65 }, { id: 3 }, { id: 3 },
  { id: 2, gapAfter: .95 }, { id: 3 }, { id: 2 }, { id: 3, gapAfter: .4 },
  { id: 3 }, { id: 2 }, ...buildings, ...buildings,
];
export const streetProps: readonly StreetTile[] = [
  ...props, ...props, ...props,
  { id: 8, gapAfter: .45 }, { id: 6 }, { id: 7, gapAfter: .8 },
  { id: 10, gapAfter: .2 }, { id: 9, gapAfter: .65 }, { id: 8 },
  { id: 7 }, { id: 6, gapAfter: .3 }, { id: 10 }, { id: 8, gapAfter: 1.1 },
  { id: 9 }, { id: 7, gapAfter: .5 }, ...props, ...props, ...props,
];

export function prepareStreetTiles(plan: readonly StreetTile[], widthFor: (id: number) => number,
  height: number): (offset: number, viewport: number) => StreetPlacement[] {
  if (!Number.isFinite(height) || height <= 0) return () => [];
  const tiles = plan.map(tile => ({ id: tile.id, width: widthFor(tile.id), gap: (tile.gapAfter ?? 0) * height }));
  if (tiles.some(tile => !Number.isFinite(tile.width) || tile.width <= 0 || !Number.isFinite(tile.gap) || tile.gap < 0)) return () => [];
  const total = tiles.reduce((sum, tile) => sum + tile.width + tile.gap, 0);
  if (!Number.isFinite(total) || total <= 0) return () => [];
  return (offset, viewport) => {
    if (!Number.isFinite(viewport) || viewport <= 0) return [];
    const d = Number.isFinite(offset) ? offset : 0;
    let x = ((d % total) + total) % total - total;
    const visible: StreetPlacement[] = [];
    while (x < viewport) {
      for (const tile of tiles) {
        if (x + tile.width + .5 > 0 && x < viewport) visible.push({ id: tile.id, x, width: tile.width });
        x += tile.width + tile.gap;
      }
    }
    return visible;
  };
}

export function visibleStreetTiles(plan: readonly StreetTile[], widthFor: (id: number) => number,
  height: number, offset: number, viewport: number): StreetPlacement[] {
  return prepareStreetTiles(plan, widthFor, height)(offset, viewport);
}
