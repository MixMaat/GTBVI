import { wrapOffset } from './scenery-627';
/** Foreground props move faster than buildings (.32), but slower than the sidewalk (.8). */
export const PROP_PARALLAX = .55;
/** Keep tile order and allow one tile of padding so transparent props never pop at the viewport edge. */
export function propTiles(files: readonly string[], width: number, viewWidth: number, offset: number) {
  const result: {file:string;x:number;tw:number}[] = [];
  if (!files.length || !(width>0) || !(viewWidth>0)) return result;
  const period=width*files.length;
  const start=-wrapOffset(offset*PROP_PARALLAX,period);
  for(let x=start-period;x<viewWidth+width;) for(const file of files){
    if(x+width>=-width && x<viewWidth+width) result.push({file,x,tw:width});
    x+=width;
  }
  return result;
}
