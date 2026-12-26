import type { RenderContext } from '../types/game';
import { sceneryPreference } from './scenery-627';
import { drawScenery } from './scenery';
import { drawSprite } from './sprites';

export function createRenderContext(ctx: CanvasRenderingContext2D | null, game = 'vluchten'): RenderContext {
    return {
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
        for (const p of pts.slice(1)) ctx.lineTo(p[0], p[1]);
        ctx.closePath(); ctx.fill();
      },
      line: (x1, y1, x2, y2, color, width) => {
        if (!ctx) return; ctx.strokeStyle = color; ctx.lineWidth = width;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      },
      scenery: (w,h,top,bottom,offset,crowd) => ctx ? drawScenery(ctx,w,h,top,bottom,offset,crowd,game === 'achtervolging' || game === 'speed' ? sceneryPreference(game) : game === 'training-creator' ? sceneryPreference('training') : crowd ? 'vice-city' : sceneryPreference('vluchten')) : false,
      sprite: (id, x, y, height, left, wheelAngle) => ctx ? drawSprite(ctx, id, x, y, height, left, wheelAngle, undefined) : false,
      emoji: (v, x, y, size) => { if (!ctx) return; ctx.font = `${Math.round(size)}px serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(v, x, y); },
    };
  }


export { CHASE_VIEW } from './chase-viewport';

export function renderFrame(ctx: CanvasRenderingContext2D | null, draw: (rc: RenderContext) => void, viewport?: { width: number; height: number }, game?: string): void {
  if (!ctx) { draw(createRenderContext(null, game)); return; }
  ctx.setTransform(viewport ? ctx.canvas.width / viewport.width : 1, 0, 0, viewport ? ctx.canvas.height / viewport.height : 1, 0, 0);
  try { draw(createRenderContext(ctx, game)); } finally { ctx.setTransform(1, 0, 0, 1, 0, 0); }
}
