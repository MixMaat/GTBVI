// Kaartminiatuur van een route in de routekiezer: de route als lijn op OpenStreetMap-tegels.
// Zonder bruikbare tegels (offline, of niet geladen) toont het alleen de lijn op een donkere achtergrond.
// Geen nieuwe kaartdienst, geen API-sleutel: dezelfde OpenStreetMap-bron als het ritscherm.
const TILE = 256;
const tegelCache = new Map<string, HTMLImageElement>();
const TILE_URL = (z: number, x: number, y: number) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;

function wereldPx(lat: number, lon: number, z: number): { x: number; y: number } {
  const s = TILE * 2 ** z;
  const sin = Math.sin((lat * Math.PI) / 180);
  return { x: ((lon + 180) / 360) * s, y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * s };
}

/** Tekent de routelijn (geo = [lat, lon][]) met tegels indien beschikbaar. Ongeldige invoer: niets tekenen. */
export function tekenRouteKaart(c: HTMLCanvasElement, geo: ReadonlyArray<readonly [number, number]>): void {
  if (geo.length < 2) return;
  const g = c.getContext?.('2d');
  if (!g) return;
  const W = c.width, H = c.height, pad = 10;
  const lats = geo.map((p) => p[0]), lons = geo.map((p) => p[1]);
  const minLa = Math.min(...lats), maxLa = Math.max(...lats), minLo = Math.min(...lons), maxLo = Math.max(...lons);
  let z = 1;
  for (let zz = 18; zz >= 1; zz--) {
    const a = wereldPx(maxLa, minLo, zz), b = wereldPx(minLa, maxLo, zz);
    if (b.x - a.x <= W - 2 * pad && b.y - a.y <= H - 2 * pad) { z = zz; break; }
  }
  const c0 = wereldPx((minLa + maxLa) / 2, (minLo + maxLo) / 2, z);
  const ox = c0.x - W / 2, oy = c0.y - H / 2;
  const draw = () => {
    g.fillStyle = '#0a0614'; g.fillRect(0, 0, W, H);
    let tegelsGetekend = false;
    const tx0 = Math.floor(ox / TILE), tx1 = Math.floor((ox + W) / TILE);
    const ty0 = Math.max(0, Math.floor(oy / TILE)), ty1 = Math.min(2 ** z - 1, Math.floor((oy + H) / TILE));
    for (let ty = ty0; ty <= ty1; ty++) {
      for (let tx = tx0; tx <= tx1; tx++) {
        const n = 2 ** z;
        const wx = ((tx % n) + n) % n;
        const key = `${z}/${wx}/${ty}`;
        let im = tegelCache.get(key);
        if (!im && typeof navigator !== 'undefined' && navigator.onLine !== false) {
          im = new Image();
          im.onload = () => draw();                       // teken opnieuw zodra de tegel er is
          im.src = TILE_URL(z, wx, ty);
          tegelCache.set(key, im);
        }
        if (im && im.complete && im.naturalWidth > 0) {
          g.drawImage(im, tx * TILE - ox, ty * TILE - oy, TILE, TILE);
          tegelsGetekend = true;
        }
      }
    }
    const P = (lat: number, lon: number) => { const p = wereldPx(lat, lon, z); return [p.x - ox, p.y - oy] as const; };
    g.lineJoin = 'round'; g.lineCap = 'round';
    g.beginPath(); geo.forEach((p, i) => { const [x, y] = P(p[0], p[1]); if (i) g.lineTo(x, y); else g.moveTo(x, y); });
    g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 5; g.stroke();
    g.strokeStyle = '#00f0ff'; g.lineWidth = 2.5; g.stroke();
    const [sx, sy] = P(geo[0]![0], geo[0]![1]);
    const [ex, ey] = P(geo[geo.length - 1]![0], geo[geo.length - 1]![1]);
    g.beginPath(); g.arc(sx, sy, 4, 0, Math.PI * 2); g.fillStyle = '#7cff6b'; g.fill();
    g.beginPath(); g.arc(ex, ey, 4, 0, Math.PI * 2); g.fillStyle = '#ff2e97'; g.fill();
    if (tegelsGetekend) {
      g.font = '10px sans-serif'; const tw = g.measureText('© OpenStreetMap').width + 6;
      g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, H - 13, tw, 13);
      g.fillStyle = '#d8d8d8'; g.fillText('© OpenStreetMap', 3, H - 3);
    }
  };
  draw();
}
