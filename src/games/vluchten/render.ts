import type { RenderContext } from '../../types/game';
import { achtervolgingsIntensiteit, type VluchtenStatus } from './model';

// Neonstad in de oorspronkelijke Wanted Ride-kleurstelling. Alle posities zijn in 720x440-eenheden.
const STAD = Array.from({ length: 34 }, (_, i) => ({
  x: (i * 83 + 17) % 720,
  w: 24 + ((i * 19) % 42),
  h: 48 + ((i * 31) % 130),
}));

export function tekenVluchten(rc: RenderContext, s: VluchtenStatus): void {
  const W = 720, H = 440, horizon = 190;
  const txt = (v: string, x: number, y: number): void => {
    rc.text(v, x, y, 22);
  };
  const enhanced = rc.scenery?.(W,H,248,368,s.distanceM*5) ?? false;
  if (!enhanced) {
  rc.gradientRect?.(0, 0, W, horizon, [[0, '#090018'], [.48, '#401052'], [.78, '#d52a86'], [1, '#ff8a3d']]);
  rc.rect(0, horizon, W, H - horizon, '#090516');
  rc.circle(560, 145, 62, '#ff9c49');
  rc.circle(560, 145, 76, 'rgba(255,76,151,.14)');

  // Stadssilhouet met neonramen.
  for (const b of STAD) {
    const x = (b.x + (s.distanceM * 1.8) % W) % W;
    rc.rect(x, horizon - b.h, b.w, b.h, '#100b27');
    rc.rect(x + 5, horizon - b.h + 13, 4, 7, '#00dff5');
    rc.rect(x + 15, horizon - b.h + 30, 4, 7, '#ff4ca5');
    rc.rect(x + 5, horizon - b.h + 49, 4, 7, '#ffcf65');
  }
  // Zijaanzicht: alle wegmarkeringen schuiven horizontaal, zoals de iconen.

  rc.rect(0, 248, W, 120, '#171126');
  rc.line?.(0, 248, W, 248, '#ff2e97', 3);
  rc.line?.(0, 368, W, 368, '#00eaff', 3);
  const offset = (s.distanceM * 5) % 100;
  for (let x = -100 + offset; x < W; x += 100) rc.rect(x, 308, 48, 3, '#ffe6ad');
  }
  const gy = 320, px = 216;
  const icon = (value: string, x: number, y: number, size: number): void => {
    if (rc.emoji) rc.emoji(value, x, y, size); else rc.text(value, x, y);
  };
  // De standaard fiets- en auto-emoji kijken naar links, zoals in Wanted Ride.
  const policeX = px + 72 + Math.min(290, Math.max(0, s.gapM) * 1.1);
  const units = ['🚲', '🚓', '🚓', '🚁', '🛡️', '🚓'];
  for (let i = Math.min(s.stars, 6) - 1; i >= 0; i--) {
    const x = policeX + i * 58;
    if (i === 3) {
      rc.polygon?.([[480, 170], [px - 28, 290], [px + 28, 290]], 'rgba(255,240,180,.20)');
      icon(units[i]!, 480, 160, 62);
    } else if (x < W + 30) {
      const id = i === 0 ? 'police' : i === 4 ? null : 'car';
      if (!id || !rc.sprite?.(id, x, gy + 30, id === 'car' ? 42 : 76, true)) icon(units[i]!, x, gy, 60);
      if (Math.floor(s.elapsed * 6) % 2) icon('🚨', x, gy - 48, 24);
    }
  }
  if (s.roadblockRemaining > 0) {
    icon('🚧', 105, gy, 65);
    if (Math.floor(s.elapsed * 4) % 2) icon('⚠️', 105, gy - 55, 30);
  }

  // Rookwolk achter de vluchter.
  if (s.smokeRemaining > 0) {
    for (let i = 0; i < 9; i++) rc.circle(245 + (i * 17 + s.elapsed * 24) % 160, 332 - (i % 3) * 15 - Math.sin(s.elapsed*3+i)*12, 17 + (i % 3) * 5, i % 2 ? '#777184' : '#a9a0b7');
  }
  // Windstrepen en speler.
  if (s.activeEffects.some((e) => e.id === 'adrenaline')) {
    for (let i = 0; i < 9; i++) rc.line?.(240+(s.elapsed*160+i*37)%120, 235 + i * 17, 360 + (s.elapsed*160+i*37)%120, 235 + i * 17, '#ffe066', 3);
  }
  if (s.activeEffects.some(e=>e.id==='adrenaline')) {
    rc.line?.(195,275,225,250,'#fff5a0',5); rc.line?.(225,250,211,284,'#fff5a0',5); rc.line?.(211,284,245,268,'#fff5a0',5);
  }
  // De vluchter staat op de voorgrond, groot genoeg om ook op mobiel direct zichtbaar te zijn.
  if (!rc.sprite?.('fugitive', px, gy + 30, 82, true)) icon('🚴', px, gy, 76);

  const druk = achtervolgingsIntensiteit(s);
  if (druk > 0) {
    const pulse = .65 + .35 * Math.sin(s.elapsed * 9);
    for (let i = 0; i < 12; i++) {
      const a = druk * pulse * .13 * (1-i/12);
      const red = `rgba(255,0,65,${a})`, blue = `rgba(0,110,255,${a})`;
      rc.rect(i*4,0,4,H,red); rc.rect(W-(i+1)*4,0,4,H,blue);
      rc.rect(0,i*3,W/2,3,red); rc.rect(W/2,i*3,W/2,3,blue);
      rc.rect(0,H-(i+1)*3,W/2,3,blue); rc.rect(W/2,H-(i+1)*3,W/2,3,red);
    }
  }
  s.activeEffects.forEach((e,i)=>rc.text(`${e.id.toUpperCase()} ${Math.ceil(e.resterend)}s`,34,208+i*24,20));
  // HUD in het canvas: compact en consequent Orbitron, geen browser-emoji's.
  rc.rect(18, 18, 684, 78, 'rgba(7,2,20,.32)');
  rc.rect(18, 18, 684, 3, '#00eaff');
  rc.text(`ACHTERVOLGING  ${'★'.repeat(s.stars)}${'☆'.repeat(6 - s.stars)}`, 34, 47, 19);
  txt(`VOORSPRONG  ${Math.max(0, Math.round(s.gapM))} m`, 34, 79);
  rc.rect(490, 34, 190, 12, '#30213e');
  rc.rect(490, 34, 190 * Math.max(0, Math.min(1, s.energy / 100)), 12, s.energy < 25 ? '#ff386f' : '#48e4a0');
  rc.rect(584,33,2,14,'#fff');
  txt(`ENERGIE ${Math.round(s.energy)}%`, 490, 79);

  if (s.messageRemaining > 0 || s.fase === 'gepakt') {
    const words = s.message.split(/\s+/);
    const regels: string[] = [];
    let regel = '';
    for (const word of words) {
      const kandidaat = regel ? `${regel} ${word}` : word;
      if (kandidaat.length > 48 && regel) { regels.push(regel); regel = word; }
      else regel = kandidaat;
    }
    if (regel) regels.push(regel);
    const zichtbaar = Math.min(3, regels.length);
    const hoogte = 12 + zichtbaar * 27;
    rc.rect(18, 102, 684, hoogte, 'rgba(7,2,20,.30)');
    rc.rect(18, 102, 3, hoogte, '#ff2e97');
    regels.slice(0, 3).forEach((line, i) => txt(line, 34, 127 + i * 27));
  }
  if (s.fase === 'gepakt' || s.fase === 'ontsnapt') {
    rc.rect(0, 0, W, H, 'rgba(55,0,30,.76)');
    txt(s.fase==='ontsnapt'?'ESCAPED!':'BUSTED!', 250, 210);
    txt('DE ACHTERVOLGING IS VOORBIJ', 205, 244);
  }
}
