import { newTraffic, stepTraffic, coastTraffic } from './road-traffic';
import { civilianVehicles } from '../ui/civilian-vehicles';
import type { RenderContext } from '../types/game';
/** Right-facing rider; opposing cars in the far lane, behind riders. Purely cosmetic. */
export function precisionTraffic() {
  const state = newTraffic();
  return {
    step(dt: number, distanceM: number) { stepTraffic(state, dt, Math.max(0,distanceM)*6, 2); },
    draw(rc: RenderContext, coast=0, roadDelta=0) {
      for (const car of coast || roadDelta ? coastTraffic(state.cars,coast,roadDelta) : state.cars) {
        const v=civilianVehicles[car.kind];
        if (car.x+v.width/2<=0 || car.x-v.width/2>=720) continue;
        rc.sprite?.(car.kind,360-car.x/2,135+(car.bottom-284)*.5,v.width*(v.ground-v.top)/1536*.5,true,car.angle);
      }
    },
  };
}
