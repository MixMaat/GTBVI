import type { RenderContext } from '../../types/game';
import type { VluchtenStatus } from './model';

const STAD = Array.from({ length: 22 }, (_, i) => ({
  x: (i * 47 + 13) % 360,
  breedte: 18 + ((i * 17) % 30),
  hoogte: 28 + ((i * 29) % 88),
  kleur: ['#170d2c', '#211039', '#29123b', '#15152f'][i % 4]!,
}));

export function tekenVluchten(rc: RenderContext, s: VluchtenStatus): void {
  const tekst = (value: string, x: number, y: number): void => { rc.rect(0, 0, 0, 0, '#ffffff'); rc.text(value, x, y); };
  const w = 360, h = 240, horizon = 105;
  rc.gradientRect?.(0, 0, w, horizon, [[0, '#09051c'], [0.55, '#42104f'], [1, '#e34b83']]);
  rc.rect(0, horizon, w, h - horizon, '#100b20');
  rc.circle(285, 58, 25, '#ffb45c');

  for (const b of STAD) {
    const x = (b.x - (s.distanceM * 0.7) % 360 + 360) % 360;
    rc.rect(x, horizon - b.hoogte, b.breedte, b.hoogte, b.kleur);
    rc.rect(x + 4, horizon - b.hoogte + 10, 3, 5, '#ffb44d');
    rc.rect(x + 11, horizon - b.hoogte + 22, 3, 5, '#00d9ee');
  }

  rc.polygon?.([[145, horizon], [215, horizon], [360, h], [0, h]], '#242032');
  rc.line?.(180, horizon + 3, 180, h, '#f5d46b', 2);
  const roadOffset = (s.distanceM * 2.4) % 34;
  for (let y = horizon + 12 - roadOffset; y < h; y += 34) {
    const scale = (y - horizon) / (h - horizon);
    rc.rect(177 - scale * 2, y, 4 + scale * 4, 9 + scale * 8, '#d8d1c5');
  }

  // Wegversperring vóór de fietser.
  if (s.roadblockRemaining > 0) {
    rc.rect(22, 158, 72, 8, '#f4f0e8');
    rc.rect(28, 148, 12, 20, '#ed3c52');
    rc.rect(49, 148, 12, 20, '#ed3c52');
    rc.rect(70, 148, 12, 20, '#ed3c52');
    rc.emoji?.('🚧', 58, 139, 34);
  }

  // Politie-inzet groeit met het sterrenniveau.
  if (s.stars >= 1) rc.emoji?.('🚴', 290 - s.gapM * 0.45, 184, 28);
  if (s.stars >= 2) rc.emoji?.('🚓', 305 - s.gapM * 0.55, 202, 34);
  if (s.stars >= 3) rc.emoji?.('🚓', 330 - s.gapM * 0.55, 174, 28);
  if (s.stars >= 4) rc.emoji?.('🚁', 250 - s.gapM * 0.25, 52, 34);
  if (s.stars >= 5) rc.emoji?.('🚔', 340 - s.gapM * 0.45, 211, 32);
  if (s.stars >= 6) rc.emoji?.('🚨', 315 - s.gapM * 0.4, 130, 28);

  if (s.smokeRemaining > 0) {
    for (let i = 0; i < 7; i++) rc.circle(190 + i * 12, 166 - (i % 3) * 13, 13 + (i % 3) * 4, i % 2 ? '#777783' : '#aaaab0');
  }

  rc.emoji?.('🚴', 112, 190, 43);
  if (s.activeEffects.some((e) => e.id === 'windvoordeel')) {
    for (let i = 0; i < 4; i++) rc.line?.(40 - i * 9, 176 + i * 9, 75 - i * 7, 176 + i * 9, '#53e6ff', 2);
  }
  if (s.activeEffects.some((e) => e.id === 'sirene')) {
    rc.circle(300, 198, 17, '#e93c60');
    rc.circle(310, 198, 17, '#327bff');
  }

  // Afstandsbalk en sterren.
  tekst(`ENERGIE ${Math.round(s.energy)}%`, 255, 39);
  rc.rect(255, 45, 91, 7, '#30243f');
  rc.rect(255, 45, 91 * Math.max(0, Math.min(1, s.energy / 100)), 7, s.energy < 25 ? '#ff405d' : '#52e6a3');
  rc.rect(14, 14, 332, 9, '#30243f');
  rc.rect(14, 14, 332 * Math.max(0, Math.min(1, s.gapM / 140)), 9, s.gapM < 30 ? '#ff3b55' : '#31d5ee');
  tekst('POLITIE', 14, 39);
  tekst('★'.repeat(s.stars) + '☆'.repeat(6 - s.stars), 14, 57);
  tekst(`${Math.round(s.gapM)} m voorsprong`, 14, 77);

  if (s.messageRemaining > 0 || s.fase === 'gepakt') {
    rc.rect(18, 211, 324, 22, '#171126');
    tekst(s.message.slice(0, 48), 25, 226);
  }
  if (s.fase === 'gepakt') {
    rc.rect(0, 0, w, h, '#450d22');
    tekst('BUSTED', 125, 120);
    tekst('JE BENT AANGEHOUDEN', 92, 145);
  }
}
