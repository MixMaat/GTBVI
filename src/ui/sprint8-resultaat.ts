import { dollars } from '../games/sprint8/geld';
// Sprint 8-resultaatkaart in de v1-indeling (v1.7.0, specificatiescherm "RESULTAAT"): gouden kader,
// verloopkaart met titel en totaalscore, raster met statistieken, knoppen. Alleen weergave.
import type { GameResult } from '../types/game';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

/** Ronden uit de resultaatmetrics (R{n} gem/piek/doel/pt), op volgorde van n. */
function rondes(res: GameResult): { n: number; avg: number; peak: number; tg: number; score: number }[] {
  const map = new Map<number, { n: number; avg: number; peak: number; tg: number; score: number }>();
  for (const m of res.metrics) {
    const d = /^R(\d+) (gem|piek|doel|geld)$/.exec(m.name);
    if (!d) continue;
    const n = Number(d[1]);
    const r = map.get(n) ?? { n, avg: 0, peak: 0, tg: 0, score: 0 };
    if (d[2] === 'gem') r.avg = m.value;
    if (d[2] === 'piek') r.peak = m.value;
    if (d[2] === 'doel') r.tg = m.value;
    if (d[2] === 'geld') r.score = m.value;
    map.set(n, r);
  }
  return [...map.values()].sort((a, b) => a.n - b.n);
}

export function bouwSprint8Resultaat(res: GameResult, opts: { onShare: () => void; onHome: () => void; datum: string; opgeslagen: string }): HTMLElement {
  const m = (naam: string) => res.metrics.find((x) => x.name === naam);
  const score = m('GELD')?.value ?? 0;
  const gehaald = m('SPRINTS GEHAALD')?.value ?? 0;
  const gem = m('GEM. SPRINTVERMOGEN')?.value ?? 0;
  const piek = m('PIEK')?.value ?? 0;
  const titel = m('titel')?.unit ?? '';

  const overlay = el('div', 's8-res-overlay');

  // Ronde-overzicht boven het kader (v1: s8list): gehaald, totaal, beste/zwakste ronde, en per ronde een regel
  const rs = rondes(res);
  const overzicht = el('div', 's8-res-overzicht');
  const gehaaldN = gehaald;
  const reg = (tekst: string) => overzicht.append(el('div', 's8-res-regel', tekst));
  reg(`Afgemaakt · sprints gehaald: ${gehaaldN} van 8`);
  reg(`Totaal: ${dollars(score)} / ${dollars(m('TEGENSTANDER')?.value ?? 0)} · gem. sprintvermogen ${Math.round(gem)} W · piek ${Math.round(piek)} W`);
  if (rs.length) {
    const beste = rs.reduce((a, r) => (r.score > a.score ? r : a));
    const zwakste = rs.reduce((a, r) => (r.score < a.score ? r : a));
    reg(`Beste ronde: ${beste.n} (${dollars(beste.score)}) · minst sterke: ${zwakste.n} (${dollars(zwakste.score)})`);
    for (const r of rs) reg(`Ronde ${r.n}: ${r.avg} W gem · ${r.peak} W piek · doel ${r.tg} W · ${dollars(r.score)}`);
  }
  overlay.append(overzicht);
  const kader = el('div', 's8-res-kader');
  kader.append(el('div', 's8-res-kop', 'RESULTAAT'));

  const kaart = el('div', 's8-res-kaart');
  kaart.append(el('div', 's8-res-spel', 'GRAND THEFT BIKE VI'), el('div', 's8-res-icoon', '🚴'));
  kaart.append(el('div', 's8-res-naam', 'SPRINT 8'), el('div', 's8-res-titel', titel.toUpperCase()));
  kaart.append(el('div', 's8-res-score', dollars(score)));

  const raster = el('div', 's8-res-raster');
  const stat = (lbl: string, waarde: string) => { const d = el('div', 's8-res-stat'); d.append(el('span', undefined, lbl), el('b', undefined, waarde)); raster.append(d); };
  stat('WEDSTRIJD', score === (m('TEGENSTANDER')?.value ?? 0) ? 'GELIJKSPEL' : score > (m('TEGENSTANDER')?.value ?? 0) ? 'GEWONNEN' : 'VERLOREN');
  stat('TEGENSTANDER', dollars(m('TEGENSTANDER')?.value ?? 0));
  stat('SPRINTS GEHAALD', `${gehaald} VAN 8`);
  stat('GEM. SPRINTVERMOGEN', `${Math.round(gem)} W`);
  stat('PIEK', `${Math.round(piek)} W`);
  stat('AFGEMAAKT', 'JA');
  kaart.append(raster);
  kaart.append(el('div', 's8-res-voet', `Speler · ${opts.datum}`));
  kader.append(kaart);

  const knoppen = el('div', 's8-res-knoppen');
  const deel = el('button', 's8-res-deel', 'DEEL (TCX)');
  deel.addEventListener('click', opts.onShare);
  // Plaats van de v1-knop OPSLAAN: een statusmelding (v2 slaat de voltooide rit automatisch op)
  const bewaard = opts.opgeslagen.startsWith('Opgeslagen');
  const status = el('div', bewaard ? 's8-res-status s8-res-status-ok' : 's8-res-status s8-res-status-fout', bewaard ? 'RIT OPGESLAGEN' : 'NIET OPGESLAGEN');
  const sluit = el('button', 's8-res-sluit', 'NAAR HOOFDMENU');
  sluit.addEventListener('click', opts.onHome);
  knoppen.append(deel, status, sluit);
  kader.append(knoppen);

  overlay.append(kader);
  return overlay;
}
