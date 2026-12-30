import { VLUCHTEN_CONFIG } from './config';
import { drawBusted } from '../../ui/busted-scene';
import { CHASE_VIEW } from '../../ui/chase-viewport';
import { civilianVehicles } from '../../ui/civilian-vehicles';
import { type TrafficCar } from './traffic';
import type { RenderContext } from '../../types/game';
import { achtervolgingsIntensiteit, unitPresence, type VluchtenStatus } from './model';

const STAD = Array.from({ length: 34 }, (_, i) => ({
  x: (i * 83 + 17) % 720,
  w: 24 + ((i * 19) % 42),
  h: 48 + ((i * 31) % 130),
}));

function tekenSter(rc: RenderContext, cx: number, cy: number, r: number, color: string): void {
  const pts: [number, number][] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5;
    const rr = i % 2 === 0 ? r : r * .44;
    pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
  }
  rc.polygon?.(pts, color);
}

function tekenWinkelIntro(rc: RenderContext, elapsed: number, x: number): void {
  // Zelfde ongewikkelde wereldafstand als weg en stoep; geen tijdgestuurde wachttijd.
  const sprite = rc.sprite;
  if (!sprite) return;
  sprite('shopBuilding', 360 + x, 246, 145);
  sprite('shopWoman', 575 + x, 246, 66, true);
  sprite('shopkeeper', 435 + x, 246, 76, false);
  sprite('shopWitness', 255 + x, 246, 72, true);
  sprite('shopCaller', 130 + x, 246, 70, true);
  sprite('shopLoot', 370 + x, 246, 34);
  if (elapsed < 3) {
    rc.rect(0, 0, 720, 42, 'rgba(8,3,22,.58)');
    rc.text('OVERVAL GEMELD  •  POLITIE ONDERWEG', 150, 29, 17);
  }
}

export function tekenVluchten(rc: RenderContext, s: VluchtenStatus, countdown = false, traffic: readonly TrafficCar[] = [], escapeProgress = 0, training = false, duration = 0, bustedSeconds?:number): void {
  const { width: W, height: H } = CHASE_VIEW;
  const horizon = 190;
  const escaped = s.fase === 'ontsnapt';
  const departure = escaped ? 850 * Math.max(0, Math.min(1, escapeProgress)) : 0;
  const worldOffset = s.distanceM * 5;
  const mirror = (x:number) => W-x;
  const animTime = s.elapsed + (escaped ? escapeProgress * 5 : 0);
  // Both Vluchten and FTP riders face right; the world moves left.
  const fallbackOffset = -worldOffset;
  const intro = worldOffset < 900;
  const enhanced = rc.scenery?.(W, H, 248, 368, worldOffset) ?? false;
  if (!enhanced) {
    rc.gradientRect?.(0, 0, W, horizon, [[0, '#090018'], [.48, '#401052'], [.78, '#d52a86'], [1, '#ff8a3d']]);
    rc.rect(0, horizon, W, H - horizon, '#090516');
    rc.circle(560, 145, 62, '#ff9c49');
    rc.circle(560, 145, 76, 'rgba(255,76,151,.14)');
    for (const b of STAD) {
      const x = ((b.x + (fallbackOffset * .36) % W) % W + W) % W;
      rc.rect(x, horizon - b.h, b.w, b.h, '#100b27');
      rc.rect(x + 5, horizon - b.h + 13, 4, 7, '#00dff5');
      rc.rect(x + 15, horizon - b.h + 30, 4, 7, '#ff4ca5');
      rc.rect(x + 5, horizon - b.h + 49, 4, 7, '#ffcf65');
    }
    rc.rect(0, 248, W, 120, '#171126');
    rc.line?.(0, 248, W, 248, '#ff2e97', 3);
    rc.line?.(0, 368, W, 368, '#00eaff', 3);
    const offset = ((fallbackOffset % 100)+100)%100;
    for (let x = -100 + offset; x < W; x += 100) rc.rect(x, 308, 48, 3, '#ffe6ad');
  }

  // Winkelintro wordt boven de gewone omgeving getekend en schuift als één geheel weg.
  if (intro && !training) tekenWinkelIntro(rc, s.elapsed, -worldOffset);

  if (!countdown) for (const car of traffic) {
    const v = civilianVehicles[car.kind];
    if (car.x + v.width / 2 <= 0 || car.x - v.width / 2 >= W) continue;
    // Traffic advances in logical +x; on screen it approaches the right-facing rider from the right.
    // Mirror both the position and the complete sprite (including the rotating wheels).
    rc.sprite?.(car.kind, mirror(car.x), car.bottom, v.width * (v.ground - v.top) / 1536, true, car.angle);
  }

  const gy = 320, px = 216; // legacy logical positions, mirrored only when drawn
  const icon = (value: string, x: number, y: number, size: number): void => {
    if (rc.emoji) rc.emoji(value, x, y, size); else rc.text(value, x, y);
  };
  const druk = achtervolgingsIntensiteit(s);

  // Zes vaste sterren rechtsboven: van links naar rechts rood zodra ze verdiend zijn.

  // Politie-eenheden compact op de onderste weghelft. Dynamiek is visueel;
  // de modelmatige voorsprong blijft leidend en wordt niet door sprites beïnvloed.
  const anchor = px + 35 + Math.max(0, s.gapM) * 1.3;
  const entryX = (level: number, target: number) => target + (1 - unitPresence(s, level)) * Math.max(0, 880 - target);
  const units: { kind: 'bike' | 'car'; x: number; bottom: number; h: number; phase: number; sprite?: 'police-dsi' | 'bearcat'; front?: boolean }[] = [];
  if (unitPresence(s, 1) > 0) units.push({ kind: 'bike', x: entryX(1, anchor - 35), bottom: 354, h: 78, phase: 0 });
  if (unitPresence(s, 2) > 0) units.push({ kind: 'bike', x: entryX(2, anchor - 8), bottom: 344, h: 76, phase: 1.4, sprite: 'police-dsi' });
  if (unitPresence(s, 3) > 0) units.push({ kind: 'car', x: entryX(3, anchor + 55), bottom: 365, h: 82, phase: 2.2 });
  if (unitPresence(s, 4) > 0) units.push({ kind: 'car', x: entryX(4, anchor + 115), bottom: 359, h: 88, phase: 3.1 });
  // Leave room above the road edge (368) for the full +/-2.5 px bob and
  // rotating tyres. Keep the Bearcat in the foremost draw layer.
  if (unitPresence(s, 6) > 0) units.push({ kind: 'car', x: entryX(6, anchor + 175), bottom: training ? 367 : 362, h: 94, phase: 4.2, sprite: 'bearcat', front: true });
  units.sort((a, b) => Number(!!a.front) - Number(!!b.front) || a.bottom - b.bottom);
  const tekenEenheid = (unit: typeof units[number]): void => {
    const drift = Math.sin(animTime * 1.35 + unit.phase) * 5;
    const bob = Math.sin(animTime * 2.1 + unit.phase) * 2.5;
    const x = mirror(Math.max(px, unit.x + drift)) + departure;
    const bottom = unit.bottom + bob;
    const half = unit.kind === 'bike' ? unit.h / 2 : unit.h * (!training && unit.sprite === 'bearcat' ? 2.54 : 2.35) / 2;
    if ((escaped && mirror(Math.max(px, unit.x + Math.sin(s.elapsed * 1.35 + unit.phase) * 5)) < -half) || x > W + half || x < -half) return;
    if (unit.kind === 'bike') {
      if (!rc.sprite?.(!training && unit.sprite === 'police-dsi' ? 'police-dsi' : 'police', x, bottom, unit.h, false)) icon('🚲', x, bottom - 30, 54);
      // Kleine rood/blauwe lampjes bij stuur/helm; behouden de politiefiets-silhouet.
      if (escaped) return;
      const blink = Math.floor(s.elapsed * 7 + unit.phase) % 2;
      rc.circle(x + 2, bottom - unit.h * .77, 5, blink ? '#ff365d' : '#1a8cff');
      rc.circle(x + 8, bottom - unit.h * .77, 4, blink ? '#1a8cff' : '#ff365d');
    } else {
      if (!rc.sprite?.(!training && unit.sprite === 'bearcat' ? 'bearcat' : 'car', x, bottom, unit.h, false, 0, escaped || (s.fase === 'gepakt' && bustedSeconds === undefined) ? undefined : s.elapsed)) icon('🚓', x, bottom - 30, 58);
      // Daklichten liggen op de bovenrand van de carrosserie, niet midden in de auto.
      if (escaped || (!training && unit.sprite === 'bearcat')) return;
      const phase = Math.floor(s.elapsed * (5 + druk * 8) + unit.phase) % 2;
      const lx = x + 1, ly = bottom - unit.h * .91;
      const glow = .18 + druk * .42;
      rc.circle(lx - 9, ly, 13, `rgba(255,25,65,${glow * .18})`);
      rc.circle(lx + 9, ly, 13, `rgba(0,125,255,${glow * .18})`);
      rc.rect(lx - 12, ly - 3, 11, 6, phase ? '#ff304f' : '#a9eaff');
      rc.rect(lx + 1, ly - 3, 11, 6, phase ? '#a9eaff' : '#168cff');
    }
  };
  // Vaste dieptelaag op basis van de wielpositie, zonder wisselen door bobbing.
  const spelerBottom = gy + 30;
  for (const unit of units.filter(u => u.kind === 'bike' && u.bottom < spelerBottom)) tekenEenheid(unit);
  if (unitPresence(s, 5) > 0) {
    const heliX = mirror(entryX(5, anchor + 130 + Math.sin(animTime * .55) * 7)) + departure;
    const heliY = 143 + Math.sin(animTime * 1.1) * 4;
    const target = mirror(px + Math.sin(s.elapsed * 1.2) * 25);
    for (let j = 0; !escaped && heliX > -94 && heliX < W + 94 && j < 5; j++) {
      const spread = 38 - j * 5;
      rc.polygon?.([[heliX, heliY + 8], [target - spread, 312], [target + spread, 312]], 'rgba(255,240,180,.065)');
    }
    if ((!escaped || mirror(entryX(5, anchor + 130 + Math.sin(s.elapsed * .55) * 7)) > -94) && heliX > -94 && heliX < W + 94 && !rc.sprite?.('helicopter', heliX, heliY + 30, 96, false)) icon('🚁', heliX, heliY, 62);
  }

  if (!escaped && s.roadblockRemaining > 0) {
    if (!rc.sprite?.('roadblock', mirror(105), gy + 30, 65)) icon('🚧', mirror(105), gy, 65);
    if (Math.floor(s.elapsed * 4) % 2) icon('⚠️', mirror(105), gy - 55, 30);
  }
  if (!escaped && s.smokeRemaining > 0) {
    for (let i = 0; i < 9; i++) rc.circle(mirror(245 + (i * 17 + s.elapsed * 24) % 160), 332 - (i % 3) * 15 - Math.sin(s.elapsed * 3 + i) * 12, 17 + (i % 3) * 5, i % 2 ? '#777184' : '#a9a0b7');
  }
  if (!escaped && s.activeEffects.some((e) => e.id === 'adrenaline')) {
    for (let i = 0; i < 9; i++) rc.line?.(mirror(240 + (s.elapsed * 160 + i * 37) % 120), 235 + i * 17, mirror(360 + (s.elapsed * 160 + i * 37) % 120), 235 + i * 17, '#ffe066', 3);
    rc.line?.(mirror(195), 275, mirror(225), 250, '#fff5a0', 5); rc.line?.(mirror(225), 250, mirror(211), 284, '#fff5a0', 5); rc.line?.(mirror(211), 284, mirror(245), 268, '#fff5a0', 5);
  }
  if (!countdown && !rc.sprite?.(training ? 'player' : 'fugitive', mirror(px), spelerBottom, 82, false)) icon('🚴', mirror(px), gy, 76);
  // Eenheden op de voorste weghelft bedekken de vluchter bij overlap.
  for (const unit of units.filter(u => u.kind === 'bike' && u.bottom >= spelerBottom)) tekenEenheid(unit);
  for (const unit of units.filter(u => u.kind === 'car')) tekenEenheid(unit);

  if (s.fase === 'achtervolging' && s.stars > 0) {
    const level = Math.max(0, Math.min(1, (s.stars - 1) / 5));
    const near = 1 - Math.min(1, Math.max(0, s.gapM) / 200);
    const urgency = .35 * level + .65 * near;
    const reach = W * (.12 + .48 * urgency);
    const strength = .22 + .48 * urgency;
    // Smooth alternating pulses, never extinguished; cap at 1.5 Hz.
    const pulse = Math.sin(s.elapsed * 2 * Math.PI * (.55 + .95 * urgency));
    for (let i = 0; i < 32; i++) {
      const fade = 1 - i / 32;
      const w = reach / 32;
      rc.rect(i * w, 0, w, H, `rgba(255,0,65,${strength * fade * (.78 + .22 * pulse)})`);
      rc.rect(W - (i + 1) * w, 0, w, H, `rgba(0,110,255,${strength * fade * (.78 - .22 * pulse)})`);
    }
  }
  // HUD stays readable above the glow.
  if (!escaped && !(s.fase === 'gepakt' && bustedSeconds !== undefined && rc.busted)) for (let i = 0; i < 6; i++) tekenSter(rc, 574 + i * 25, 28, 10, i < s.stars ? '#f04462' : '#f5f5f8');
  if (!escaped && !(s.fase === 'gepakt' && bustedSeconds !== undefined && rc.busted)) s.activeEffects.forEach((e, i) => {
    const id = e.id === 'rookbom' ? 'smoke' : e.id === 'sirene' ? 'siren' : e.id === 'wegversperring' ? 'roadblock' : 'adrenaline';
    rc.sprite?.(id, 20, 214 + i * 28, 24);
    rc.text(`${e.id.toUpperCase()} ${Math.ceil(e.resterend)}s`, 38, 208 + i * 28, 20);
  });
  if (!training && !countdown && (s.fase === 'op-de-vlucht' || s.fase === 'achtervolging')) {
    const fmt = (n:number) => `${Math.floor(Math.max(0,Math.ceil(n))/60)}:${String(Math.max(0,Math.ceil(n))%60).padStart(2,'0')}`;
    const warm = s.fase === 'op-de-vlucht';
    const label = warm ? `De achtervolging begint over ${Math.max(0,Math.ceil(VLUCHTEN_CONFIG.warmingUpSeconds-s.elapsed))} s` : duration ? `Nog ${fmt(duration-s.chaseElapsed)} ontsnappen` : `Survival · ${fmt(s.chaseElapsed)} overleefd`;
    rc.rect(155,48,410,warm?46:27,'rgba(8,3,22,.80)');
    rc.text(label,360,68,16,'center');
    if (warm) rc.text(duration ? `Doel: ${duration/60} min ontsnappen · warming-up telt niet mee` : 'Survival · warming-up telt niet mee',360,85,11,'center');
  }
  if (s.fase === 'gepakt') {
    // The view applies the cinematic effect after the scene has been drawn.
    drawBusted(rc, W, H, bustedSeconds, mirror(px), spelerBottom - 41);
  } else if (s.fase === 'ontsnapt') {
    rc.text('ESCAPED!', 360, 90, 44, 'center');
    rc.text('DE ACHTERVOLGING IS VOORBIJ', 360, 120, 18, 'center');
  }
}
