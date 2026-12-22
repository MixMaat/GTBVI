import type { RenderContext } from '../../types/game';
import { achtervolgingsIntensiteit, type VluchtenStatus } from './model';

// Neonstad in de oorspronkelijke Wanted Ride-kleurstelling. Alle posities zijn in 720x440-eenheden.
const STAD = Array.from({ length: 34 }, (_, i) => ({
  x: (i * 83 + 17) % 720,
  w: 24 + ((i * 19) % 42),
  h: 48 + ((i * 31) % 130),
}));


/** Winkelintro schuift vanaf 3 seconden in 4,5 seconden volledig naar links uit beeld. */
export function winkelIntroOffset(elapsed: number): number {
  const t = Number.isFinite(elapsed) ? Math.max(0, elapsed) : 0;
  if (t <= 3) return 0;
  return -800 * Math.min(1, (t - 3) / 4.5);
}

function tekenWinkelIntro(rc: RenderContext, elapsed: number): void {
  if (elapsed >= 7.5 || !rc.sprite) return;
  const height = 340;
  const width = height * 1731 / 843;
  const left = 360 + winkelIntroOffset(elapsed) - width / 2;
  const bottom = 388;
  // Eerst de winkel, daarna de losse voorgrondobjecten en personen.
  rc.sprite('escapeShop', left + width / 2, bottom, height);
  const scale = height / 843;
  const xAt = (sourceX: number) => left + (sourceX - 22) * scale;
  rc.sprite('escapeLoot', xAt(831.5), bottom - 8 * scale, 101 * scale);
  rc.sprite('escapeWoman', xAt(607), bottom - 3 * scale, 408 * scale);
  // De winkelier wees in het bronbeeld naar rechts; spiegel alleen deze persoon,
  // zodat hij naar links wijst, in de richting waarin de vluchter wegrijdt.
  rc.sprite('escapeShopkeeper', xAt(956), bottom - 12 * scale, 393 * scale, true);
  rc.sprite('escapeWitness', xAt(1261), bottom - 2 * scale, 410 * scale);
  rc.sprite('escapeCaller', xAt(1507), bottom - 1 * scale, 415 * scale);
}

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
  // De winkeloverval is een tijdelijke openingslaag; hij schuift weg zodra de rit op gang komt.
  tekenWinkelIntro(rc, s.elapsed);

  const gy = 320, px = 216;
  const icon = (value: string, x: number, y: number, size: number): void => {
    if (rc.emoji) rc.emoji(value, x, y, size); else rc.text(value, x, y);
  };
  // De standaard fiets- en auto-emoji kijken naar links, zoals in Wanted Ride.
  const druk = achtervolgingsIntensiteit(s);
  const policeX = px + 72 + Math.min(290, Math.max(0, s.gapM) * 1.1);
  const units = ['🚲', '🚓', '🚓', '🚁', '🛡️', '🚓'];
  for (let i = Math.min(s.stars, 6) - 1; i >= 0; i--) {
    const x = policeX + i * 58;
    if (i === 3) {
      const target = px + Math.sin(s.elapsed * 2.2) * 55;
      for (let j = 0; j < 5; j++) {
        const spread = 48 - j * 7;
        rc.polygon?.([[480, 180], [target - spread, 350], [target + spread, 350]], 'rgba(255,240,180,.045)');
      }
      if (!rc.sprite?.('helicopter', 480, 190, 86, true)) icon(units[i]!, 480, 160, 62);
    } else if (x < W + 30) {
      const id = i === 0 ? 'police' : i === 4 ? null : 'car';
      if (!id || !rc.sprite?.(id, x, gy + 30, id === 'car' ? 42 : 76, true)) icon(units[i]!, x, gy, 60);
      if (id) {
        const phase = Math.floor(s.elapsed * (3 + druk * 7) + i) % 2;
        const lx = x + (id === 'police' ? -20 : phase ? 5 : -5);
        const ly = gy + 30 - (id === 'car' ? 39 : 52);
        const blue = phase === 0;
        const glow = id === 'police' ? 0.08 + druk * 0.24 : 0.05 + druk * 0.12;
        const radius = id === 'police' ? 3 + druk * 4 : 3;
        for (let r = radius * 5; r >= radius; r -= radius) rc.circle(lx, ly, r, blue ? `rgba(0,125,255,${glow / 3})` : `rgba(255,25,65,${glow / 3})`);
        rc.circle(lx, ly, radius, blue ? '#a5eaff' : '#ffb1b1');
      }
    }
  }
  if (s.roadblockRemaining > 0) {
    if (!rc.sprite?.('roadblock', 105, gy + 30, 65)) icon('🚧', 105, gy, 65);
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
  // De vluchter komt na de eerste drie seconden in beeld, terwijl de winkel uit beeld schuift.
  if (s.elapsed >= 3 && !rc.sprite?.('fugitive', px, gy + 30, 82, true)) icon('🚴', px, gy, 76);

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
  s.activeEffects.forEach((e,i)=>{
    const id = e.id === 'rookbom' ? 'smoke' : e.id === 'sirene' ? 'siren' : e.id === 'wegversperring' ? 'roadblock' : 'adrenaline';
    rc.sprite?.(id, 20, 214+i*28, 24);
    rc.text(`${e.id.toUpperCase()} ${Math.ceil(e.resterend)}s`,38,208+i*28,20);
  });
  if (s.fase === 'gepakt' || s.fase === 'ontsnapt') {
    rc.rect(0, 0, W, H, 'rgba(55,0,30,.76)');
    txt(s.fase==='ontsnapt'?'ESCAPED!':'BUSTED!', 250, 210);
    txt('DE ACHTERVOLGING IS VOORBIJ', 205, 244);
  }
}
