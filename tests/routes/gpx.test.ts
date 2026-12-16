// GPX-import (Fase A): geldig, zonder hoogte, onvolledige hoogte, ongeldige bestanden, grootte, maximale stijging.
import { describe, it, expect } from 'vitest';
import { parseGpx, GPX_MAX_BYTES, haversine } from '../../src/services/routes/gpx';

type P = { lat: number; lon: number; ele?: number };
const LAT_PER_M = 1 / 111195;   // ≈ 1 m in breedtegraad
function gpx(pts: P[], opts: { name?: string; tag?: 'trkpt' | 'rtept' } = {}): string {
  const tag = opts.tag ?? 'trkpt';
  const body = pts.map((p) => `<${tag} lat="${p.lat}" lon="${p.lon}">${p.ele !== undefined ? `<ele>${p.ele}</ele>` : ''}</${tag}>`).join('');
  const name = opts.name ? `<metadata><name>${opts.name}</name></metadata>` : '';
  return `<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1" xmlns="http://www.topografix.com/GPX/1/1">${name}<trk><trkseg>${body}</trkseg></trk></gpx>`;
}
/** 5 punten, 100 m van elkaar, noord-zuid, met oplopende hoogte (0,5,10,15,20 m). */
const RECHT: P[] = [0, 1, 2, 3, 4].map((i) => ({ lat: 52 + i * 100 * LAT_PER_M, lon: 5, ele: i * 5 }));

describe('GPX – geldig bestand met hoogte', () => {
  it('leest afstand, gemeten stijging en profiel', () => {
    const r = parseGpx(gpx(RECHT, { name: 'Testroute' }), 'test.gpx');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.route.name).toBe('Testroute');
    expect(r.route.bron).toBe('gpx');
    expect(Math.abs(r.route.distanceM - 400)).toBeLessThan(4);          // 4 × 100 m
    expect(r.route.ascentM).toBe(20);                                   // 0→20 m, gemeten
    expect(r.route.descentM).toBe(0);
    expect(r.route.ascentBron).toBe('gemeten');
    expect(r.route.profile).not.toBeNull();
    expect(r.route.hoogteNotitie).toBeNull();
  });

  it('hervemonstert op 25 m: coördinaten en profiel hebben ongeveer afstand/25 punten', () => {
    const r = parseGpx(gpx(RECHT), 'x.gpx');
    if (!r.ok) throw new Error('verwacht ok');
    const verwacht = Math.round(r.route.distanceM / 25);
    expect(Math.abs((r.route.geo?.length ?? 0) - verwacht)).toBeLessThanOrEqual(2);
    expect(r.route.profile?.d.length).toBe(r.route.geo?.length);
  });

  it('maximale stijging over 100 m (10 %) wordt herkend', () => {
    const steil: P[] = [{ lat: 52, lon: 5, ele: 0 }, { lat: 52 + 100 * LAT_PER_M, lon: 5, ele: 10 }, { lat: 52 + 200 * LAT_PER_M, lon: 5, ele: 10 }];
    const r = parseGpx(gpx(steil), 'steil.gpx');
    if (!r.ok) throw new Error('verwacht ok');
    expect(r.route.maxGradePct).not.toBeNull();
    expect(Math.abs((r.route.maxGradePct ?? 0) - 10)).toBeLessThan(1);
  });

  it('dubbele punten tellen niet mee voor de afstand', () => {
    const dubbel: P[] = [RECHT[0]!, RECHT[0]!, RECHT[1]!, RECHT[2]!];
    const r = parseGpx(gpx(dubbel), 'd.gpx');
    if (!r.ok) throw new Error('verwacht ok');
    expect(Math.abs(r.route.distanceM - 200)).toBeLessThan(3);
  });

  it('rtept wordt gebruikt als er geen trkpt is', () => {
    const r = parseGpx(gpx(RECHT, { tag: 'rtept' }), 'r.gpx');
    expect(r.ok).toBe(true);
  });

  it('naam: uit <name>, anders de bestandsnaam zonder .gpx', () => {
    const zonder = parseGpx(gpx(RECHT), 'Mijn_Berg.gpx');
    expect(zonder.ok && zonder.route.name).toBe('Mijn_Berg');
  });
});

describe('GPX – zonder of met onvolledige hoogte (B3: niets verzinnen)', () => {
  const zonderHoogte: P[] = RECHT.map(({ lat, lon }) => ({ lat, lon }));

  it('wordt geladen en is rijdbaar: afstand en coördinaten wel, stijging en profiel niet', () => {
    const r = parseGpx(gpx(zonderHoogte), 'geen-hoogte.gpx');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.route.distanceM).toBeGreaterThan(300);
    expect(r.route.geo).not.toBeNull();
    expect(r.route.ascentM).toBeNull();
    expect(r.route.descentM).toBeNull();
    expect(r.route.maxGradePct).toBeNull();
    expect(r.route.profile).toBeNull();
    expect(r.route.ascentBron).toBeNull();
    expect(r.route.hoogteNotitie).toContain('geen hoogtegegevens');
  });

  it('onvolledige hoogte (slechts enkele punten): geen stijging, wel melding', () => {
    const deels = RECHT.map((p, i) => (i === 2 ? { lat: p.lat, lon: p.lon } : p));
    const r = parseGpx(gpx(deels), 'deels.gpx');
    if (!r.ok) throw new Error('verwacht ok');
    expect(r.route.ascentM).toBeNull();
    expect(r.route.profile).toBeNull();
    expect(r.route.hoogteNotitie).toContain('onvolledig');
  });
});

describe('GPX – ongeldige bestanden', () => {
  it('geen XML: ongeldig-xml', () => {
    const r = parseGpx('dit is geen xml <<<', 'x.gpx');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('ongeldig-xml');
  });

  it('andere XML (geen gpx-root): geen-gpx', () => {
    const r = parseGpx('<?xml version="1.0"?><kml><Document/></kml>', 'x.kml');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('geen-gpx');
  });

  it('minder dan 3 bruikbare punten: te-weinig-punten', () => {
    const r = parseGpx(gpx(RECHT.slice(0, 2)), 'kort.gpx');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('te-weinig-punten');
  });

  it('ongeldige coördinaten worden overgeslagen en geteld', () => {
    const met = [...RECHT.slice(0, 3), { lat: 200, lon: 5, ele: 1 }, { lat: 52, lon: 500, ele: 1 }];
    const r = parseGpx(gpx(met), 'slecht.gpx');
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.overgeslagenPunten).toBe(2);
  });

  it('bestand groter dan 10 MB: te-groot', () => {
    const groot = '<gpx>' + 'x'.repeat(GPX_MAX_BYTES + 1) + '</gpx>';
    const r = parseGpx(groot, 'groot.gpx');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('te-groot');
  });
});

describe('afstandshulp (haversine)', () => {
  it('1° breedtegraad ≈ 111,2 km', () => {
    expect(Math.abs(haversine(0, 0, 1, 0) - 111195)).toBeLessThan(100);
  });
});
