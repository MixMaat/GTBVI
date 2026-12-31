import { coastTraffic, newTraffic, paintRoadVehicle, stepTraffic, trafficWidth } from '../shared/road-traffic';
import type { RenderContext } from '../types/game';
import { drawSprite } from './sprites';

// Existing arena patch deliberately keeps road vehicles off stadium tracks.
export function roadTrafficAllowed(environment: string): boolean {
  return !['colosseum','roubaix','philips-stadion','az-stadion','de-kuip'].includes(environment);
}

// View-local cosmetic traffic, using the existing 720-unit traffic model.
// Time comes from the ride or multiplayer frame, never from an extra timer.
export function createOncomingTraffic() {
  let state = newTraffic();
  let lastTime: number | undefined;
  let lastOffset = 0;
  const logicalDelta = (pixels: number, width: number) => Math.max(0, pixels) * 720 / Math.max(1, width);
  function advance(dt: number, pixels: number, width: number): void {
    if (!Number.isFinite(dt) || !Number.isFinite(pixels) || dt <= 0) return;
    stepTraffic(state, dt, logicalDelta(pixels, width));
  }
  return {
    advance,
    sync(seconds: number, offset: number, width: number): void {
      if (!Number.isFinite(seconds) || !Number.isFinite(offset)) return;
      if (lastTime === undefined || seconds < lastTime) {
        state = newTraffic();
        lastTime = seconds; lastOffset = offset;
        return;
      }
      const dt = seconds - lastTime;
      const delta = Math.max(0, offset - lastOffset);
      lastTime = seconds; lastOffset = offset;
      // Do not advance on repeated HUD updates (including pause). Do not
      // teleport traffic if a view catches up after a long interruption.
      if (dt > 0) advance(Math.min(dt, 1), delta * Math.min(1, 1 / dt), width);
    },
    coast(dt: number, pixels: number, width: number): void {
      if (!Number.isFinite(dt) || !Number.isFinite(pixels) || dt <= 0) return;
      state.cars = coastTraffic(state.cars, dt, logicalDelta(pixels, width))
        .filter(car => car.x - trafficWidth(car) / 2 < 720);
    },
    draw(g: CanvasRenderingContext2D, width: number, roadTop: number, roadBottom: number, playerFacesLeft: boolean): void {
      const roadHeight = roadBottom - roadTop;
      if (!(width > 0 && roadHeight > 0)) return;
      const scale = Math.min(width / 720, roadHeight / 120);
      const rc: Pick<RenderContext, 'sprite' | 'rect'> = {
        sprite: (id, x, bottom, height, left, angle, light, independent) =>
          drawSprite(g, id, x, bottom, height, left, angle, undefined, light, independent),
        rect: (x, y, w, h, color) => { g.fillStyle = color; g.fillRect(x, y, w, h); },
      };
      g.save();
      for (const car of state.cars) {
        const x = car.x * width / 720;
        const half = trafficWidth(car) * scale / 2;
        if (x + half <= 0 || x - half >= width) continue;
        const bottom = roadTop + (car.bottom - 248) * roadHeight / 120;
        // Logical traffic travels to +x. Mirror the whole vehicle only when
        // the player faces right; the wheels mirror with the body.
        paintRoadVehicle(rc, car, playerFacesLeft ? x : width - x, bottom, scale, !playerFacesLeft);
      }
      g.restore();
    },
  };
}
