import type { RenderContext } from '../../types/game';
import type { VluchtenStatus } from './model';

const STAD = Array.from({ length: 28 }, (_, i) => ({
  x: (i * 47 + 13) % 360,
  breedte: 13 + ((i * 17) % 25),
  hoogte: 25 + ((i * 29) % 76),
  kleur: ['#100b28', '#1b1038', '#24103b', '#15152f'][i % 4]!,
}));

function tekenFiets(rc: RenderContext, x: number, y: number, schaal: number, politie = false): void {
  const wiel = politie ? '#7cecff' : '#ffcc5a';
  const frame = politie ? '#45e7ff' : '#ff2e97';
  const r = 10 * schaal;
  rc.circle(x - 15 * schaal, y, r, '#080714');
  rc.circle(x + 17 * schaal, y, r, '#080714');
  rc.circle(x - 15 * schaal, y, r - 2 * schaal, wiel);
  rc.circle(x + 17 * schaal, y, r - 2 * schaal, wiel);
  rc.line?.(x - 15 * schaal, y, x - 2 * schaal, y - 12 * schaal, frame, 2 * schaal);
  rc.line?.(x - 2 * schaal, y - 12 * schaal, x + 17 * schaal, y, frame, 2 * schaal);
  rc.line?.(x + 17 * schaal, y, x - 15 * schaal, y, frame, 2 * schaal);
  rc.line?.(x - 2 * schaal, y - 12 * schaal, x + 5 * schaal, y - 18 * schaal, frame, 2 * schaal);
  rc.circle(x + 2 * schaal, y - 31 * schaal, 5 * schaal, politie ? '#ffe4b5' : '#f6c39b');
  rc.line?.(x + 1 * schaal, y - 26 * schaal, x - 4 * schaal, y - 13 * schaal, politie ? '#7cecff' : '#ff8a3d', 5 * schaal);
  rc.line?.(x - 2 * schaal, y - 18 * schaal, x + 9 * schaal, y - 17 * schaal, '#f5e6ff', 3 * schaal);
  rc.line?.(x - 4 * schaal, y - 13 * schaal, x - 14 * schaal, y - 2 * schaal, '#f5e6ff', 3 * schaal);
}

function tekenPolitieauto(rc: RenderContext, x: number, y: number, schaal: number): void {
  rc.rect(x - 25 * schaal, y - 15 * schaal, 50 * schaal, 19 * schaal, '#dce6f2');
  rc.rect(x - 13 * schaal, y - 23 * schaal, 27 * schaal, 11 * schaal, '#93c8e8');
  rc.rect(x - 5 * schaal, y - 27 * schaal, 11 * schaal, 4 * schaal, '#ff365e');
  rc.rect(x + 7 * schaal, y - 27 * schaal, 10 * schaal, 4 * schaal, '#29dfff');
  rc.circle(x - 15 * schaal, y + 5 * schaal, 6 * schaal, '#080714');
  rc.circle(x + 16 * schaal, y + 5 * schaal, 6 * schaal, '#080714');
  rc.rect(x - 4 * schaal, y - 7 * schaal, 8 * schaal, 4 * schaal, '#17243a');
}

export function tekenVluchten(rc: RenderContext, s: VluchtenStatus): void {
  const w = 360, h = 240, horizon = 105;
  // Zonsondergang en silhouetstad, in dezelfde neonstijl als de oorspronkelijke Wanted Ride.
  rc.gradientRect?.(0, 0, w, horizon, [[0, '#09051c'], [0.52, '#351047'], [0.82, '#a21c78'], [1, '#ff8a3d']]);
  rc.circle(285, 67, 34, '#ff9c49');
  rc.circle(285, 67, 29, '#ffbd58');
  for (const b of STAD) {
    const x = (b.x - (s.distanceM * 0.7) % 360 + 360) % 360;
    rc.rect(x, horizon - b.hoogte, b.breedte, b.hoogte, b.kleur);
    for (let wy = horizon - b.hoogte + 9; wy < horizon - 7; wy += 13) {
      rc.rect(x + 4, wy, 2, 4, '#ffb44d');
      if (b.breedte > 20) rc.rect(x + 10, wy + 4, 2, 4, '#00d9ee');
    }
  }
  // Weg met verdwijnpunt en neon-raster.
  rc.rect(0, horizon, w, h - horizon, '#080817');
  rc.polygon?.([[145, horizon], [215, horizon], [360, h], [0, h]], '#211b32');
  for (let i = 0; i < 13; i++) {
    const x = i * 30;
    rc.line?.(180, horizon, x, h, i % 2 ? '#124a61' : '#174052', 1);
  }
  const offset = (s.distanceM * 2.4) % 25;
  for (let y = horizon + 8 - offset; y < h; y += 25) {
    const scale = (y - horizon) / (h - horizon);
    rc.rect(178 - scale * 2, y, 4 + scale * 4, 7 + scale * 6, '#e8d9b2');
  }
  // Wegversperring.
  if (s.roadblockRemaining > 0) {
    rc.rect(35, 155, 88, 8, '#e9e9ee');
    for (let i = 0; i < 4; i++) rc.rect(42 + i * 20, 145, 10, 20, i % 2 ? '#f5e6ff' : '#ff365e');
    rc.rect(32, 164, 94, 4, '#ff8a3d');
  }
  // Vluchter en politie-eenheden.
  tekenFiets(rc, 116, 194, 1.05, false);
  if (s.stars >= 1) tekenFiets(rc, 285 - s.gapM * 0.32, 184, 0.72, true);
  if (s.stars >= 2) tekenPolitieauto(rc, 305 - s.gapM * 0.35, 210, 0.75);
  if (s.stars >= 3) tekenPolitieauto(rc, 330 - s.gapM * 0.35, 180, 0.58);
  if (s.stars >= 4) rc.emoji?.('🚁', 250 - s.gapM * 0.15, 54, 25);
  if (s.stars >= 5) tekenPolitieauto(rc, 340 - s.gapM * 0.28, 220, 0.55);
  if (s.stars >= 6) { rc.circle(320, 129, 10, '#ff365e'); rc.circle(337, 129, 10, '#29dfff'); }
  if (s.smokeRemaining > 0) {
    for (let i = 0; i < 9; i++) rc.circle(190 + i * 9, 168 - (i % 3) * 11, 12 + (i % 3) * 3, i % 2 ? '#777783' : '#a9a9b5');
  }
  if (s.activeEffects.some((e) => e.id === 'windvoordeel')) {
    for (let i = 0; i < 5; i++) rc.line?.(42 - i * 7, 169 + i * 8, 84 - i * 7, 169 + i * 8, '#53e6ff', 2);
  }
  if (s.activeEffects.some((e) => e.id === 'sirene')) {
    rc.circle(300, 198, 13, '#e93c60'); rc.circle(314, 198, 13, '#327bff');
  }
  // Compacte in-game indicatoren; de uitgebreide cijfers staan in de HTML-HUD.
  rc.rect(10, 10, 340, 8, '#21172f');
  rc.rect(10, 10, 340 * Math.max(0, Math.min(1, s.gapM / 140)), 8, s.gapM < 30 ? '#ff365e' : '#31d5ee');
  rc.rect(260, 25, 88, 6, '#21172f');
  rc.rect(260, 25, 88 * Math.max(0, Math.min(1, s.energy / 100)), 6, s.energy < 25 ? '#ff365e' : '#52e6a3');
  if (s.messageRemaining > 0 || s.fase === 'gepakt') {
    rc.rect(12, 214, 336, 18, 'rgba(9,3,22,.88)');
    rc.text(s.message.slice(0, 54), 17, 227);
  }
  if (s.fase === 'gepakt') {
    rc.rect(0, 0, w, h, 'rgba(69,13,34,.78)');
    rc.text('AANGEHOUDEN', 135, 120);
  }
}
