import type { RenderContext } from '../types/game';

/** Shared end scene, matching Vluchten. Coordinates scale with the viewport. */
export function drawBusted(rc: RenderContext, w: number, h: number): void {
  rc.rect(0, 0, w, h, 'rgba(110,110,120,.72)');
  rc.rect(0, 0, w, h, 'rgba(5,5,12,.28)');
  rc.text('BUSTED!', w/2, h*232/440, w*44/720, 'center');
}
