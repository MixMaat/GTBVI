// Visuele fixture (alleen voor screenshots en controles, NIET in de productie-build): draait de ECHTE app
// met de ECHTE Sprint 8-module, maar met een handmatige klok (ManualClock) in plaats van de browserklok.
// Daardoor blijft de trainerlease-watchdog correct en is het resultaat in seconden bereikbaar.
// Het vermogen (400 W) haalt elke sprint; scenario 'afgebroken' breekt halverwege af via de knop Afbreken.
import '../../src/ui/v1-stijl.css';
import { createApp } from '../../src/app';
import { SimulatorAdapter } from '../../src/services/device/adapters/simulator';
import { ManualClock } from '../../src/core/clock';
import { openDb, Repo } from '../../src/services/storage/db';
import { createProfile, setActiveProfile, type RideRecord } from '../../src/services/storage/rides';
import sprint8 from '../../src/games/sprint8/game';
import ftpTest from '../../src/games/ftp-test/game';
import { freeRideModule } from '../../src/games/free-ride/game';

const scenario = new URLSearchParams(location.search).get('scenario') ?? 'voltooid';
const root = document.getElementById('root')!;
const clock = new ManualClock(0);
const sim = new SimulatorAdapter(() => clock.now());
const db = await openDb(`visueel-s8-${scenario}-${Date.now()}`);
const profiel = await createProfile(db, { name: 'Testrijder', kg: 75, ftp: 200 });
await setActiveProfile(db, profiel.id);
const app = createApp({ root, games: [freeRideModule, ftpTest, sprint8], adapter: sim, clock, loopMs: null, db, wakeLockApi: undefined });
// De app verbindt de simulator zelf (zoals in de echte app): zo ziet de DeviceManager de verbinding.
await (app.device as unknown as { connect: () => Promise<void> }).connect();

(window as unknown as Record<string, unknown>).__debug = { app, clock, sim };
const knop = (t: string) => [...document.querySelectorAll('button')].find((b) => b.textContent === t) as HTMLButtonElement | undefined;
const wacht = (fn: () => boolean) => new Promise<void>((r) => { const t = () => (fn() ? r() : setTimeout(t, 10)); t(); });

await wacht(() => !!knop('SPRINT 8'));
// Simulator: vermogen 400 W en cadans 100 rpm via de schuifregelaars (de app neemt die waarden elke 0,5 s over).
const schuiven = document.querySelectorAll<HTMLInputElement>('.sim input[type=range]');
if (schuiven.length >= 2) {
  schuiven[0]!.value = '400'; schuiven[0]!.dispatchEvent(new Event('input'));
  schuiven[1]!.value = '100'; schuiven[1]!.dispatchEvent(new Event('input'));
}
knop('SPRINT 8')!.click();
await wacht(() => !!knop('▶ START'));
knop('▶ START')!.click();
await wacht(() => app.session.state === 'countdown');
clock.advance(3000); app.loopTick();
await wacht(() => app.session.state === 'running');

if (scenario === 'handmatig') { document.title = 'handmatig'; } else {
const afbreekPunt = scenario === 'afgebroken' ? 300 : Infinity;   // 300 stappen van 0,5 s = 150 s
for (let s = 0; s < 8000 && app.session.state === 'running'; s++) {   // stappen van 0,5 s: de sessie begrenst dt op 0,5 s
  if (s === afbreekPunt) {
    [...document.querySelectorAll('button')].find((b) => b.textContent?.includes('Afbreken'))!.click();
    await wacht(() => !!knop('JA, AFBREKEN'));
    knop('JA, AFBREKEN')!.click();
    break;
  }
  clock.advance(500);
  app.loopTick();
}
}
if (scenario !== 'handmatig') await wacht(() => app.session.state === 'closed' || app.session.state === 'idle');
await new Promise((r) => setTimeout(r, 400));
if (scenario === 'handmatig') { /* geen automatische afronding */ } else {
const ritten = await new Repo<RideRecord, string>(db, 'rideHistory').all();
const eindscherm = app.router.currentId === 'eindscherm';
document.title = `klaar|${scenario}|eindscherm=${eindscherm}|ritten=${ritten.length}|gameIds=${ritten.map((r) => r.gameId).join(',')}`;
}
