import type { RenderContext } from '../../types/game';
import type { VluchtenStatus } from './model';

// Neonstad in de oorspronkelijke Wanted Ride-kleurstelling. Alle posities zijn in 720x440-eenheden.
const STAD = Array.from({ length: 34 }, (_, i) => ({
  x: (i * 83 + 17) % 720,
  w: 24 + ((i * 19) % 42),
  h: 48 + ((i * 31) % 130),
}));

function fiets(rc: RenderContext, x: number, y: number, scale: number, kleur = '#ff8a3d'): void {
  const r = 13 * scale;
  rc.circle(x - 22 * scale, y, r, '#08051a');
  rc.circle(x + 24 * scale, y, r, '#08051a');
  rc.circle(x - 22 * scale, y, r * .72, '#00eaff');
  rc.circle(x + 24 * scale, y, r * .72, '#00eaff');
  rc.line?.(x - 22 * scale, y, x, y - 20 * scale, kleur, 3 * scale);
  rc.line?.(x, y - 20 * scale, x + 24 * scale, y, kleur, 3 * scale);
  rc.line?.(x - 22 * scale, y, x + 5 * scale, y, kleur, 3 * scale);
  rc.line?.(x + 5 * scale, y, x, y - 20 * scale, kleur, 3 * scale);
  rc.line?.(x + 5 * scale, y, x + 13 * scale, y - 23 * scale, '#00eaff', 2 * scale);
  rc.line?.(x + 13 * scale, y - 23 * scale, x + 25 * scale, y - 23 * scale, '#00eaff', 2 * scale);
  // Renner: romp, hoofd, armen en benen.
  rc.circle(x + 1 * scale, y - 47 * scale, 7 * scale, '#ffbf8b');
  rc.line?.(x - 2 * scale, y - 40 * scale, x + 12 * scale, y - 26 * scale, kleur, 7 * scale);
  rc.line?.(x + 5 * scale, y - 32 * scale, x + 23 * scale, y - 25 * scale, '#ffbf8b', 3 * scale);
  rc.line?.(x + 7 * scale, y - 28 * scale, x - 8 * scale, y - 8 * scale, '#ffe066', 4 * scale);
  rc.line?.(x - 8 * scale, y - 8 * scale, x + 5 * scale, y, '#ffe066', 4 * scale);
  rc.line?.(x + 7 * scale, y - 28 * scale, x + 20 * scale, y - 8 * scale, '#ffe066', 4 * scale);
  rc.line?.(x + 20 * scale, y - 8 * scale, x + 24 * scale, y, '#ffe066', 4 * scale);
  rc.line?.(x - 5 * scale, y - 54 * scale, x + 6 * scale, y - 55 * scale, '#00eaff', 4 * scale);
}

function politieauto(rc: RenderContext, x: number, y: number, scale: number, pulse: boolean): void {
  rc.rect(x - 39 * scale, y - 17 * scale, 78 * scale, 25 * scale, '#11172b');
  rc.polygon?.([[x - 23 * scale, y - 18 * scale], [x - 12 * scale, y - 32 * scale], [x + 17 * scale, y - 32 * scale], [x + 29 * scale, y - 18 * scale]], '#172b49');
  rc.rect(x - 13 * scale, y - 30 * scale, 27 * scale, 10 * scale, '#78eaff');
  rc.circle(x - 23 * scale, y + 8 * scale, 8 * scale, '#070711');
  rc.circle(x + 24 * scale, y + 8 * scale, 8 * scale, '#070711');
  rc.rect(x - 10 * scale, y - 40 * scale, 10 * scale, 5 * scale, pulse ? '#ff2e97' : '#00eaff');
  rc.rect(x + 1 * scale, y - 40 * scale, 10 * scale, 5 * scale, pulse ? '#00eaff' : '#ff2e97');
  rc.line?.(x - 33 * scale, y - 8 * scale, x + 33 * scale, y - 8 * scale, '#f4f4f4', 2 * scale);
}

export function tekenVluchten(rc: RenderContext, s: VluchtenStatus): void {
  const W = 720, H = 440, horizon = 190;
  const txt = (v: string, x: number, y: number): void => {
    rc.text(v, x, y);
  };
  rc.gradientRect?.(0, 0, W, horizon, [[0, '#090018'], [.48, '#401052'], [.78, '#d52a86'], [1, '#ff8a3d']]);
  rc.rect(0, horizon, W, H - horizon, '#090516');
  rc.circle(560, 145, 62, '#ff9c49');
  rc.circle(560, 145, 76, 'rgba(255,76,151,.14)');

  // Stadssilhouet met neonramen.
  for (const b of STAD) {
    const x = (b.x - (s.distanceM * 1.8) % W + W) % W;
    rc.rect(x, horizon - b.h, b.w, b.h, '#100b27');
    rc.rect(x + 5, horizon - b.h + 13, 4, 7, '#00dff5');
    rc.rect(x + 15, horizon - b.h + 30, 4, 7, '#ff4ca5');
    rc.rect(x + 5, horizon - b.h + 49, 4, 7, '#ffcf65');
  }
  // Wegperspectief en neonraster.
  rc.polygon?.([[285, horizon], [435, horizon], [720, H], [0, H]], '#171126');
  rc.line?.(285, horizon, 0, H, '#ff2e97', 2);
  rc.line?.(435, horizon, 720, H, '#00eaff', 2);
  for (let i = 1; i <= 11; i++) {
    const y = horizon + i * i * 2.05;
    if (y < H) rc.line?.(0, y, W, y, 'rgba(0,230,255,.55)', 1);
  }
  for (let x = -360; x <= 1080; x += 48) rc.line?.(360, horizon, x, H, 'rgba(0,230,255,.36)', 1);
  const roadOffset = (s.distanceM * 7) % 54;
  for (let y = horizon + 18 - roadOffset; y < H; y += 54) {
    const scale = (y - horizon) / (H - horizon);
    rc.rect(356 - scale * 4, y, 7 + scale * 8, 18 + scale * 12, '#ffe6ad');
  }

  // Wegversperring op de rijlijn.
  if (s.roadblockRemaining > 0) {
    rc.rect(75, 294, 112, 12, '#f4f0e8');
    for (let i = 0; i < 4; i++) {
      rc.rect(82 + i * 27, 278, 14, 31, '#ff386f');
      rc.line?.(82 + i * 27, 278, 96 + i * 27, 309, '#fff', 3);
    }
    rc.circle(82,274,5,Math.floor(s.elapsed*2)%2?'#ffdb50':'#a04010');
    rc.circle(177,274,5,Math.floor(s.elapsed*2)%2?'#a04010':'#ffdb50');
    rc.text('WEGVERSPERRING', 70, 265);
  }

  // Politie-eenheden bewegen naar voren naarmate de voorsprong kleiner wordt.
  const near = Math.max(0, 1 - s.gapM / 140);
  if (s.stars >= 1) fiets(rc, 590 - near * 190, 355, .72, '#38d9ff');
  if (s.stars >= 2) politieauto(rc, 620 - near * 210, 390, 1.05, Math.floor(s.elapsed * 3) % 2 === 0);
  if (s.stars >= 3) politieauto(rc, 510 - near * 130, 330, .72, Math.floor(s.elapsed * 4) % 2 === 0);
  if (s.stars >= 4) {
    rc.line?.(490, 85 + Math.sin(s.elapsed * 2) * 5, 550, 85, '#00eaff', 3);
    rc.line?.(520, 67, 520, 101, '#ff2e97', 4);
    rc.circle(520, 83, 6, '#dcefff');
  }
  if (s.stars >= 5) politieauto(rc, 665 - near * 170, 300, .62, true);
  if (s.stars >= 6) rc.circle(655 - near * 150, 255, 13, '#ff2e97');

  // Rookwolk achter de vluchter.
  if (s.smokeRemaining > 0) {
    for (let i = 0; i < 9; i++) rc.circle(245 + (i * 17 + s.elapsed * 24) % 160, 332 - (i % 3) * 15 - Math.sin(s.elapsed*3+i)*12, 17 + (i % 3) * 5, i % 2 ? '#777184' : '#a9a0b7');
  }
  // Windstrepen en speler.
  if (s.activeEffects.some((e) => e.id === 'adrenaline')) {
    for (let i = 0; i < 9; i++) rc.line?.(15+(s.elapsed*160+i*37)%120, 235 + i * 17, 135 + (s.elapsed*160+i*37)%120, 235 + i * 17, '#ffe066', 3);
  }
  if (s.activeEffects.some(e=>e.id==='adrenaline')) {
    rc.line?.(195,275,225,250,'#fff5a0',5); rc.line?.(225,250,211,284,'#fff5a0',5); rc.line?.(211,284,245,268,'#fff5a0',5);
  }
  // De vluchter staat op de voorgrond, groot genoeg om ook op mobiel direct zichtbaar te zijn.
  fiets(rc, 220, 382, 1.65, '#ff8a3d');

  if (s.activeEffects.some(e=>e.id==='sirene')) {
    rc.rect(0,0,720,440,Math.floor(s.elapsed*3)%2?'rgba(255,0,70,.15)':'rgba(0,100,255,.15)');
  }
  s.activeEffects.forEach((e,i)=>txt(`${e.id.toUpperCase()} ${Math.ceil(e.resterend)}s`,490,110+i*22));
  // HUD in het canvas: compact en consequent Orbitron, geen browser-emoji's.
  rc.rect(18, 18, 684, 62, 'rgba(7,2,20,.82)');
  rc.rect(18, 18, 684, 3, '#00eaff');
  txt(`ACHTERVOLGING  ${'★'.repeat(s.stars)}${'☆'.repeat(6 - s.stars)}`, 34, 47);
  txt(`VOORSPRONG  ${Math.max(0, Math.round(s.gapM))} m`, 34, 68);
  rc.rect(490, 31, 190, 12, '#30213e');
  rc.rect(490, 31, 190 * Math.max(0, Math.min(1, s.energy / 100)), 12, s.energy < 25 ? '#ff386f' : '#48e4a0');
  rc.rect(584,30,2,14,'#fff');
  txt(`ENERGIE ${Math.round(s.energy)}%`, 490, 66);

  if (s.messageRemaining > 0 || s.fase === 'gepakt') {
    rc.rect(18, 96, 470, 78, 'rgba(7,2,20,.88)');
    rc.rect(18, 96, 5, 78, '#ff2e97');
    const words = s.message.split(/\s+/);
    const regels: string[] = [];
    let regel = '';
    for (const word of words) {
      const kandidaat = regel ? `${regel} ${word}` : word;
      if (kandidaat.length > 58 && regel) { regels.push(regel); regel = word; }
      else regel = kandidaat;
    }
    if (regel) regels.push(regel);
    regels.slice(0, 3).forEach((line, i) => txt(line, 34, 120 + i * 19));
  }
  if (s.fase === 'gepakt' || s.fase === 'ontsnapt') {
    rc.rect(0, 0, W, H, 'rgba(55,0,30,.76)');
    txt(s.fase==='ontsnapt'?'ESCAPED!':'BUSTED!', 250, 210);
    txt('DE ACHTERVOLGING IS VOORBIJ', 205, 244);
  }
}
