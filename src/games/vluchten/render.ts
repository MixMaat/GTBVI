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

function tekenWinkelIntro(rc: RenderContext, elapsed: number): void {
  // De introductie is onderdeel van de speltijd, niet van de externe countdown.
  // Eerst 2,5 s volledig zichtbaar, daarna in 3,5 s naar links uit beeld.
  const slide = elapsed <= 2.5 ? 0 : Math.min(1, (elapsed - 2.5) / 3.5);
  const x = -slide * 760;
  const sprite = rc.sprite;
  if (!sprite) return;
  sprite('shopBuilding', 360 + x, 382, 350);
  // Vaste personenlaag: winkelier is gespiegeld en wijst naar links, de vluchtrichting.
  sprite('shopWoman', 145 + x, 370, 132);
  sprite('shopkeeper', 285 + x, 374, 148, true);
  sprite('shopWitness', 465 + x, 374, 142);
  sprite('shopCaller', 590 + x, 374, 138);
  sprite('shopLoot', 350 + x, 378, 74);
  if (elapsed < 2.5) {
    rc.rect(0, 0, 720, 42, 'rgba(8,3,22,.58)');
    rc.text('OVERVAL GEMELD  •  POLITIE ONDERWEG', 150, 29, 17);
  }
}

export function tekenVluchten(rc: RenderContext, s: VluchtenStatus): void {
  const W = 720, H = 440, horizon = 190;
  const txt = (v: string, x: number, y: number): void => rc.text(v, x, y, 22);
  const intro = s.elapsed < 6;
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
  if (intro) tekenWinkelIntro(rc, s.elapsed);

  const gy = 320, px = 216;
  const icon = (value: string, x: number, y: number, size: number): void => {
    if (rc.emoji) rc.emoji(value, x, y, size); else rc.text(value, x, y);
  };
  const druk = achtervolgingsIntensiteit(s);

  // Zes vaste sterren rechtsboven: van links naar rechts rood zodra ze verdiend zijn.
  for (let i = 0; i < 6; i++) tekenSter(rc, 574 + i * 25, 28, 10, i < s.stars ? '#f04462' : '#f5f5f8');

  // De politie vormt een compacte colonne op de onderste weghelft. Nieuwe eenheden
  // sluiten vooraan aan; lichte overlap is toegestaan, maar nooit over de vluchter heen.
  const anchor = px + 180 + Math.min(220, Math.max(0, s.gapM) * .30);
  const units: { kind: 'bike' | 'car'; x: number; bottom: number; h: number }[] = [];
  const stars = Math.max(0, Math.min(6, s.stars));
  if (stars >= 1) units.push({ kind: 'bike', x: anchor + 55, bottom: 351, h: 76 });
  if (stars >= 2) units.push({ kind: 'bike', x: anchor + 105, bottom: 343, h: 72 });
  if (stars >= 3) units.push({ kind: 'car', x: anchor + 8, bottom: 360, h: 66 });
  if (stars >= 4) units.push({ kind: 'car', x: anchor + 145, bottom: 365, h: 72 });
  if (stars >= 6) units.push({ kind: 'car', x: anchor - 28, bottom: 365, h: 78 });
  // Teken achterste/hogere voertuigen eerst; grotere, lagere voertuigen komen op de voorgrond.
  units.sort((a, b) => a.bottom - b.bottom);
  for (const unit of units) {
    const x = Math.max(px + 38, Math.min(W + 100, unit.x));
    if (unit.kind === 'bike') {
      if (!rc.sprite?.('police', x, unit.bottom, unit.h, true)) icon('🚲', x, unit.bottom - 30, 54);
    } else {
      if (!rc.sprite?.('car', x, unit.bottom, unit.h, true)) icon('🚓', x, unit.bottom - 30, 58);
      const phase = Math.floor(s.elapsed * (4 + druk * 9) + unit.x) % 2;
      const lx = x + (phase ? 10 : -10), ly = unit.bottom - unit.h * .57;
      const glow = .10 + druk * .28;
      for (let r = 22; r >= 6; r -= 5) rc.circle(lx, ly, r, phase ? `rgba(0,125,255,${glow / 5})` : `rgba(255,25,65,${glow / 5})`);
      rc.circle(lx, ly, 5 + druk * 2, phase ? '#a5eaff' : '#ffb1b1');
    }
  }
  if (stars >= 5) {
    const heliX = Math.min(575, anchor + 115);
    const target = px + Math.sin(s.elapsed * 1.2) * 32;
    for (let j = 0; j < 5; j++) {
      const spread = 42 - j * 6;
      rc.polygon?.([[heliX, 155], [target - spread, 295], [target + spread, 295]], 'rgba(255,240,180,.055)');
    }
    if (!rc.sprite?.('helicopter', heliX, 178, 96, true)) icon('🚁', heliX, 135, 62);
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
      const a = Math.min(.34, druk * pulse * .24 * (1 - i / 18));
      rc.rect(i * 3, 0, 3, H, `rgba(255,0,65,${a})`);
      rc.rect(W - (i + 1) * 3, 0, 3, H, `rgba(0,110,255,${a})`);
    }
  }
  s.activeEffects.forEach((e, i) => {
    const id = e.id === 'rookbom' ? 'smoke' : e.id === 'sirene' ? 'siren' : e.id === 'wegversperring' ? 'roadblock' : 'adrenaline';
    rc.sprite?.(id, 20, 214 + i * 28, 24);
    rc.text(`${e.id.toUpperCase()} ${Math.ceil(e.resterend)}s`, 38, 208 + i * 28, 20);
  });
  if (s.fase === 'gepakt' || s.fase === 'ontsnapt') {
    rc.rect(0, 0, W, H, 'rgba(55,0,30,.76)');
    txt(s.fase === 'ontsnapt' ? 'ESCAPED!' : 'BUSTED!', 250, 210);
    txt('DE ACHTERVOLGING IS VOORBIJ', 205, 244);
  }
}
