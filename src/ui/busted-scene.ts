import type { RenderContext } from '../types/game';
import { bustedFrame } from '../shared/busted-motion';

/** A single warm flash, progressive monochrome, a camera push and a sharp end title. */
export function drawBusted(rc: RenderContext, w: number, h: number, seconds?:number, x=w/2, y=h*.7): void {
  if (seconds !== undefined && rc.busted) { rc.busted(w,h,seconds,x,y); return; }
  // Compatibility with simple render contexts and old replay callers.
  rc.rect(0, 0, w, h, 'rgba(110,110,120,.72)');
  rc.rect(0, 0, w, h, 'rgba(5,5,12,.28)');
  rc.text('BUSTED!', w/2, h*232/440, w*44/720, 'center');
}
const buffers=new WeakMap<HTMLCanvasElement,HTMLCanvasElement>();
export function paintBusted(g:CanvasRenderingContext2D, seconds:number, x:number, y:number, w:number, h:number):void {
  const canvas=g.canvas, W=canvas.width,H=canvas.height;
  if(!W||!H)return;
  let buffer=buffers.get(canvas);
  if(!buffer){buffer=canvas.ownerDocument.createElement('canvas');buffers.set(canvas,buffer);}
  if(buffer.width!==W||buffer.height!==H){buffer.width=W;buffer.height=H;}
  const b=buffer.getContext('2d');if(!b)return;
  b.clearRect(0,0,W,H);b.drawImage(canvas,0,0);
  const f=bustedFrame(seconds), reduced=canvas.ownerDocument.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false;
  const zoom=reduced?1:f.zoom, cw=W/zoom,ch=H/zoom;
  const sx=Math.max(0,Math.min(W-cw,(x/w)*W-cw*.5)),sy=Math.max(0,Math.min(H-ch,(y/h)*H-ch*.53));
  // Interpolate crop origin from the full frame. Canvas clip prevents overflow.
  g.save();g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,W,H);
  g.filter=`grayscale(${f.gray})`;g.drawImage(buffer,sx,sy,cw,ch,0,0,W,H);g.filter='none';
  if(!reduced&&f.flash>0){g.fillStyle=`rgba(255,215,35,${f.flash})`;g.fillRect(0,0,W,H);}
  const vignette=g.createRadialGradient(W*.5,H*.5,H*.12,W*.5,H*.5,Math.hypot(W,H)*.55);
  vignette.addColorStop(0,'rgba(0,0,0,0)');vignette.addColorStop(1,`rgba(0,0,0,${f.shade+.22*f.title})`);
  g.fillStyle=vignette;g.fillRect(0,0,W,H);
  if(f.title>0){
    g.globalAlpha=f.title;const band=H*.21;
    const strip=g.createLinearGradient(0,H/2-band,0,H/2+band);
    strip.addColorStop(0,'rgba(0,0,0,0)');strip.addColorStop(.34,'rgba(0,0,0,.62)');strip.addColorStop(.66,'rgba(0,0,0,.62)');strip.addColorStop(1,'rgba(0,0,0,0)');
    g.fillStyle=strip;g.fillRect(0,H/2-band,W,band*2);
    const size=Math.min(W*.135,H*.23);g.font=`900 ${size}px Bungee, Impact, sans-serif`;
    g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';g.lineWidth=Math.max(2,size*.065);
    g.strokeStyle='#151515';g.fillStyle='#f6f6f6';g.shadowColor='rgba(0,0,0,.75)';g.shadowBlur=size*.15;
    g.strokeText('BUSTED!',W/2,H*.49,W*.94);g.fillText('BUSTED!',W/2,H*.49,W*.94);
  }
  g.restore();
}
