// Export van een rit naar TCX (Garmin Training Center), zoals v1 die maakt voor delen naar Strava.
// Pure functie: geen DOM, geen netwerk.
import type { RideSample } from '../../types/game';

const esc = (s: string) => s.replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' } as Record<string, string>)[c]!);

export function buildTcx(opts: { name: string; startedAt: number; samples: readonly RideSample[] }): string {
  const start = new Date(opts.startedAt).toISOString();
  let dist = 0;
  const points = opts.samples.map((s, i) => {
    if (i > 0) dist += ((s.speedKmh ?? 0) / 3.6) * ((s.t - opts.samples[i - 1]!.t) / 1000);
    const time = new Date(opts.startedAt + s.t).toISOString();
    return '<Trackpoint>'
      + `<Time>${time}</Time>`
      + `<DistanceMeters>${dist.toFixed(1)}</DistanceMeters>`
      + (s.heartRate !== null ? `<HeartRateBpm><Value>${s.heartRate}</Value></HeartRateBpm>` : '')
      + (s.cadence !== null ? `<Cadence>${Math.round(s.cadence)}</Cadence>` : '')
      + '<Extensions><TPX xmlns="http://www.garmin.com/xmlschemas/ActivityExtension/v2">'
      + `<Watts>${Math.round(s.power ?? 0)}</Watts>`
      + '</TPX></Extensions></Trackpoint>';
  }).join('');
  const total = (opts.samples.at(-1)?.t ?? 0) / 1000;
  return '<?xml version="1.0" encoding="UTF-8"?>'
    + '<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2">'
    + `<Activities><Activity Sport="Biking"><Id>${start}</Id>`
    + `<Lap StartTime="${start}"><TotalTimeSeconds>${total.toFixed(1)}</TotalTimeSeconds>`
    + `<DistanceMeters>${dist.toFixed(1)}</DistanceMeters><Intensity>Active</Intensity><TriggerMethod>Manual</TriggerMethod>`
    + `<Track>${points}</Track></Lap><Notes>${esc(opts.name)}</Notes></Activity></Activities></TrainingCenterDatabase>`;
}
