import { paintBusted } from './busted-scene';
import type { RenderContext } from '../types/game';
import { sceneryPreference, sceneryTravelOffset } from './scenery-627';
import { drawScenery } from './scenery';
import type { RiderId } from './rider-choice';
import { drawSprite } from './sprites';
import { isCivilian } from './civilian-vehicles';
export function createRenderContext(ctx: CanvasRenderingContext2D | null, game = 'vluchten', rider?: RiderId): RenderContext {
    return {
      busted: (w,h,seconds,x,y) => { if(ctx) paintBusted(ctx,seconds,x,y,w,h); },
      text: (v, x, y, size = 10, align = 'left') => { if (!ctx) return; ctx.save(); ctx.font = `${size}px Orbitron, sans-serif`; ctx.fillStyle = '#ffffff'; ctx.textAlign = align; ctx.textBaseline = 'alphabetic'; ctx.shadowColor = 'rgba(0,0,0,.8)'; ctx.shadowBlur = 2; ctx.fillText(v, x, y); ctx.restore(); },
      circle: (x, y, r, color) => { if (!ctx) return; ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); },
      rect: (x, y, w, h, color) => { if (!ctx) return; ctx.fillStyle = color; ctx.fillRect(x, y, w, h); },
      gradientRect: (x, y, w, h, stops) => {
        if (!ctx) return;
        const g = ctx.createLinearGradient(0, y, 0, y + h);
        for (const [o, c] of stops) g.addColorStop(o, c);
        ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
      },
      polygon: (pts, color) => {
        if (!ctx || pts.length === 0) return;
        ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(pts[0]![0], pts[0]![1]);
        for (const p of pts.slice(1)) ctx.lineTo(p[0]!, p[1]!);
        ctx.closePath(); ctx.fill();
      },
      line: (x1, y1, x2, y2, color, width) => {
        if (!ctx) return; ctx.strokeStyle = color; ctx.lineWidth = width;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      },
      scenery: (w,h,top,bottom,offset,crowd) => {
        if (!ctx) return false;
        const chase = game === 'achtervolging' || game === 'speed';
        const pursuit = game === 'vluchten' || game === 'ftp-test';
        const environment = chase || pursuit || game === 'sprint8' ? sceneryPreference(game) : game === 'training-creator' ? sceneryPreference('training') : crowd ? 'vice-city' : sceneryPreference('vluchten');
        if (drawScenery(ctx,w,h,top,bottom,pursuit ? sceneryTravelOffset(game,offset) : offset,game === 'sprint8' && Boolean(crowd),environment)) return true;
        if (!chase) return false;
        // Temporary moving fallback while scenery images load; same positive-distance convention.
        const d = Number.isFinite(offset) ? offset : 0;
        const wrap = (v:number,p:number) => ((v%p)+p)%p;
        ctx.fillStyle='#452650'; ctx.fillRect(0,0,w,h);
        ctx.fillStyle='#21152f';
        for(let x=-wrap(d*.25,60)-60;x<w;x+=60) ctx.fillRect(x,top-45,44,45);
        ctx.fillStyle='#252139'; ctx.fillRect(0,top,w,bottom-top);
        ctx.fillStyle='#ffe066';
        for(let x=-wrap(d,48);x<w;x+=48) ctx.fillRect(x,(top+bottom)/2,24,2);
        return true;
      },
      sprite: (id, x, y, height, left, wheelAngle, lightPhase, independentWheelMotion) => {
        if ((isCivilian(id) || (independentWheelMotion && (id === 'car' || id === 'bearcat'))) && (game === 'speed' || game === 'achtervolging' || game === 'ftp-test')) {
          const environment = sceneryPreference(game);
          // Same closed-arena behaviour as AZ; retain the existing FTP exception.
          if (environment === 'colosseum' || environment === 'roubaix' || (game !== 'ftp-test' && (environment === 'philips-stadion' || environment === 'az-stadion' || environment === 'de-kuip'))) return false;
        }
        return ctx ? drawSprite(ctx, id, x, y, height, left, wheelAngle, id === 'player' || (id === 'fugitive' && game === 'vluchten' && rider !== 'player') ? rider : undefined, lightPhase, independentWheelMotion) : false;
      },
      emoji: (v, x, y, size) => { if (!ctx) return; ctx.font = `${Math.round(size)}px serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(v, x, y); },
    };
  }

export { CHASE_VIEW } from './chase-viewport';
export function renderFrame(ctx: CanvasRenderingContext2D | null, draw: (rc: RenderContext) => void, viewport?: { width: number; height: number }, game?: string, rider?: RiderId): void {
  if (!ctx) { draw(createRenderContext(null, game, rider)); return; }
  ctx.setTransform(viewport ? ctx.canvas.width / viewport.width : 1, 0, 0, viewport ? ctx.canvas.height / viewport.height : 1, 0, 0);
  try { draw(createRenderContext(ctx, game, rider)); } finally { ctx.setTransform(1, 0, 0, 1, 0, 0); }
}
