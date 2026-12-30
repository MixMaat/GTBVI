/** Pure presentation timeline; never changes the ride or score. */
export const BUSTED_MOTION_S = 2.4;
export const BUSTED_CUE_S = 5.2;
const clamp = (x:number) => Math.max(0,Math.min(1,x));
const smooth = (x:number) => {const t=clamp(x);return t*t*(3-2*t);};
export function bustedFrame(seconds:number) {
  const t = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const u = clamp(t/BUSTED_MOTION_S);
  return { rate:(1-u)**2, coast:BUSTED_MOTION_S*(1-(1-u)**3)/3,
    zoom:1+.58*smooth(t/2.6), gray:smooth((t-.18)/2.3),
    flash:t<.09?.48*smooth(t/.09):.48*(1-smooth((t-.09)/.65)),
    title:smooth((t-.78)/.7), shade:.26*smooth((t-.3)/2.1) };
}
