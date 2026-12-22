import type { RenderContext } from '../../types/game';
import { achtervolgingsIntensiteit, type VluchtenStatus } from './model';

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

function tekenWinkelIntro(rc: RenderContext, elapsed: number, distanceM: number): void {
  // De winkel staat al tijdens de startcountdown in beeld. Tijdens de rit
  // schuiven alle intro-objecten met de wereld mee naar rechts; omstanders
  // krijgen een iets andere parallaxfactor voor diepte.
  const departure = Math.max(0, Math.min(1, (elapsed - 3) / 3.5));
  const roadMotion = Math.min(120, distanceM * 1.8);
  const x = departure * 900 + roadMotion;
  const sprite = rc.sprite;
  if (!sprite) return;
  // Winkel op de achtergrond/bovenste rand van de weg, personen kleiner op de stoep.
  sprite('shopBuilding', 360 + x * .92, 250, 92);
  sprite('shopWoman', 145 + x * 1.04, 250, 39);
  sprite('shopkeeper', 285 + x * 1.04, 250, 43, true);
  sprite('shopWitness', 465 + x * 1.04, 250, 40);
  sprite('shopCaller', 590 + x * 1.04, 250, 39);
  sprite('shopLoot', 350 + x, 250, 20);
  if (elapsed < 3) {
    rc.rect(0, 0, 720, 42, 'rgba(8,3,22,.58)');
    rc.text('OVERVAL GEMELD  •  POLITIE ONDERWEG', 150, 29, 17);
  }
}

export function tekenVluchten(rc: RenderContext, s: VluchtenStatus): void {
  const W = 720, H = 440, horizon = 190;
  const txt = (v: string, x: number, y: number): void => rc.text(v, x, y, 22);
  const intro = s.elapsed < 6.5;
  const enhanced = rc.scenery?.(W, H, 248, 368, s.distanceM * 5) ?? false;
  if (!enhanced) {
    rc.gradientRect?.(0, 0, W, horizon, [[0, '#090018'], [.48, '#401052'], [.78, '#d52a86'], [1, '#ff8a3d']]);
    rc.rect(0, horizon, W, H - horizon, '#090516');
    rc.circle(560, 145, 62, '#ff9c49');
    rc.circle(560, 145, 76, 'rgba(255,76,151,.14)');
    for (const b of STAD) {
      const x = (b.x + (s.distanceM * 1.8) % W) % W;
      rc.rect(x, horizon - b.h, b.w, b.h, '#100b27');
      rc.rect(x + 5, horizon - b.h + 13, 4, 7, '#00dff5');
      rc.rect(x + 15, horizon - b.h + 30, 4, 7, '#ff4ca5');
      rc.rect(x + 5, horizon - b.h + 49, 4, 7, '#ffcf65');
    }
    rc.rect(0, 248, W, 120, '#171126');
    rc.line?.(0, 248, W, 248, '#ff2e97', 3);
    rc.line?.(0, 368, W, 368, '#00eaff', 3);
    const offset = (s.distanceM * 5) % 100;
    for (let x = -100 + offset; x < W; x += 100) rc.rect(x, 308, 48, 3, '#ffe6ad');
  }

  // Winkelintro wordt boven de gewone omgeving getekend en schuift als één geheel weg.
  if (intro) tekenWinkelIntro(rc, s.elapsed, s.distanceM);

  const gy = 320, px = 216;
  const icon = (value: string, x: number, y: number, size: number): void => {
    if (rc.emoji) rc.emoji(value, x, y, size); else rc.text(value, x, y);
  };
  const druk = achtervolgingsIntensiteit(s);

  // Zes vaste sterren rechtsboven: van links naar rechts rood zodra ze verdiend zijn.
  for (let i = 0; i < 6; i++) tekenSter(rc, 574 + i * 25, 28, 10, i < s.stars ? '#f04462' : '#f5f5f8');

  // Politie-eenheden compact op de onderste weghelft. Dynamiek is visueel;
  // de modelmatige voorsprong blijft leidend en wordt niet door sprites beïnvloed.
  const anchor = px + 150 + Math.min(205, Math.max(0, s.gapM) * .24);
  const units: { kind: 'bike' | 'car'; x: number; bottom: number; h: number; phase: number; front?: boolean }[] = [];
  const stars = Math.max(0, Math.min(6, s.stars));
  if (stars >= 1) units.push({ kind: 'bike', x: anchor + 54, bottom: 354, h: 78, phase: 0 });
  if (stars >= 2) units.push({ kind: 'bike', x: anchor + 83, bottom: 344, h: 76, phase: 1.4 });
  if (stars >= 3) units.push({ kind: 'car', x: anchor + 135, bottom: 365, h: 82, phase: 2.2 });
  if (stars >= 4) units.push({ kind: 'car', x: anchor + 205, bottom: 359, h: 88, phase: 3.1 });
  if (stars >= 6) units.push({ kind: 'car', x: anchor + 270, bottom: 369, h: 96, phase: 4.2, front: true });
  // Fietsers eerst, daarna auto's; de derde auto wordt als laatste getekend en ligt vooraan.
  units.sort((a, b) => (a.kind === b.kind ? Number(a.front) - Number(b.front) || a.bottom - b.bottom : a.kind === 'bike' ? -1 : 1));
  for (const unit of units) {
    const drift = Math.sin(s.elapsed * 1.35 + unit.phase) * 5;
    const bob = Math.sin(s.elapsed * 2.1 + unit.phase) * 2.5;
    const x = Math.max(px + 38, Math.min(W + 100, unit.x + drift));
    const bottom = unit.bottom + bob;
    if (unit.kind === 'bike') {
      if (!rc.sprite?.('police', x, bottom, unit.h, true)) icon('🚲', x, bottom - 30, 54);
      // Kleine rood/blauwe lampjes bij stuur/helm; behouden de politiefiets-silhouet.
      const blink = Math.floor(s.elapsed * 7 + unit.phase) % 2;
      rc.circle(x + 2, bottom - unit.h * .77, 5, blink ? '#ff365d' : '#1a8cff');
      rc.circle(x + 8, bottom - unit.h * .77, 4, blink ? '#1a8cff' : '#ff365d');
    } else {
      if (!rc.sprite?.('car', x, bottom, unit.h, true)) icon('🚓', x, bottom - 30, 58);
      // Daklichten liggen op de bovenrand van de carrosserie, niet midden in de auto.
      const phase = Math.floor(s.elapsed * (5 + druk * 8) + unit.phase) % 2;
      const lx = x + 1, ly = bottom - unit.h * .91;
      const glow = .18 + druk * .42;
      rc.circle(lx - 9, ly, 13, `rgba(255,25,65,${glow * .18})`);
      rc.circle(lx + 9, ly, 13, `rgba(0,125,255,${glow * .18})`);
      rc.rect(lx - 12, ly - 3, 11, 6, phase ? '#ff304f' : '#a9eaff');
      rc.rect(lx + 1, ly - 3, 11, 6, phase ? '#a9eaff' : '#168cff');
    }
  }
  if (stars >= 5) {
    const heliX = Math.min(590, anchor + 130 + Math.sin(s.elapsed * .55) * 7);
    const heliY = 128 + Math.sin(s.elapsed * 1.1) * 4;
    const target = px + Math.sin(s.elapsed * 1.2) * 25;
    for (let j = 0; j < 5; j++) {
      const spread = 38 - j * 5;
      rc.polygon?.([[heliX, heliY + 8], [target - spread, 312], [target + spread, 312]], 'rgba(255,240,180,.065)');
    }
    if (!rc.sprite?.('helicopter', heliX, heliY + 30, 96, true)) icon('🚁', heliX, heliY, 62);
  }

  if (s.roadblockRemaining > 0) {
    if (!rc.sprite?.('roadblock', 105, gy + 30, 65)) icon('🚧', 105, gy, 65);
    if (Math.floor(s.elapsed * 4) % 2) icon('⚠️', 105, gy - 55, 30);
  }
  if (s.smokeRemaining > 0) {
    for (let i = 0; i < 9; i++) rc.circle(245 + (i * 17 + s.elapsed * 24) % 160, 332 - (i % 3) * 15 - Math.sin(s.elapsed * 3 + i) * 12, 17 + (i % 3) * 5, i % 2 ? '#777184' : '#a9a0b7');
  }
  if (s.activeEffects.some((e) => e.id === 'adrenaline')) {
    for (let i = 0; i < 9; i++) rc.line?.(240 + (s.elapsed * 160 + i * 37) % 120, 235 + i * 17, 360 + (s.elapsed * 160 + i * 37) % 120, 235 + i * 17, '#ffe066', 3);
    rc.line?.(195, 275, 225, 250, '#fff5a0', 5); rc.line?.(225, 250, 211, 284, '#fff5a0', 5); rc.line?.(211, 284, 245, 268, '#fff5a0', 5);
  }
  if (!rc.sprite?.('fugitive', px, gy + 30, 82, true)) icon('🚴', px, gy, 76);

  if (druk > 0) {
    const pulse = .65 + .35 * Math.sin(s.elapsed * 9);
    for (let i = 0; i < 18; i++) {
      const a = Math.min(.58, druk * pulse * .42 * (1 - i / 18));
      rc.rect(i * 4, 0, 4, H, `rgba(255,0,65,${Math.min(.88, a * 1.8)})`);
      rc.rect(W - (i + 1) * 4, 0, 4, H, `rgba(0,110,255,${Math.min(.88, a * 1.8)})`);
    }
  }
  s.activeEffects.forEach((e, i) => {
    const id = e.id === 'rookbom' ? 'smoke' : e.id === 'sirene' ? 'siren' : e.id === 'wegversperring' ? 'roadblock' : 'adrenaline';
    rc.sprite?.(id, 20, 214 + i * 28, 24);
    rc.text(`${e.id.toUpperCase()} ${Math.ceil(e.resterend)}s`, 38, 208 + i * 28, 20);
  });
  if (s.fase === 'gepakt') {
    // Canvas-overlay: stilstaand eindbeeld. De shell schakelt de canvasweergave
    // naar grijstinten; de speler bevestigt daarna zelf het resultaat.
    rc.rect(0, 0, W, H, 'rgba(110,110,120,.72)');
    rc.rect(0, 0, W, H, 'rgba(5,5,12,.28)');
    rc.text('BUSTED!', 275, 232, 38);
  } else if (s.fase === 'ontsnapt') {
    rc.rect(0, 0, W, H, 'rgba(5,20,35,.72)');
    txt('ESCAPED!', 235, 210);
    txt('DE ACHTERVOLGING IS VOORBIJ', 170, 244);
  }
}
