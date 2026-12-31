// Opstart. Spellen worden automatisch ontdekt; ongeldige spellen worden NIET geladen (zie registry).
import { createApp } from './app';
import { discover, buildRegistry } from './core/registry';
import { SimulatorAdapter } from './services/device/adapters/simulator';
import { FtmsAdapter } from './services/device/adapters/ftms';
import { WebBluetoothLayer } from './services/device/ftms/ble';
import { systemClock } from './core/clock';
import type { GameModule } from './types/game';
import { openDb } from './services/storage/db';
import { attachDownloadCenter } from './ui/download-center';
const modules = import.meta.glob('./games/*/game.ts', { eager: true }) as Record<string, { default: GameModule }>;
import { filterZichtbaar } from './games/zichtbaar';
const { games, issues } = buildRegistry(discover(filterZichtbaar(modules)));
for (const i of issues) console.warn(`[registry] ${i.gameFolder}: ${i.message}`);

const root = document.getElementById('app');
if (!root) throw new Error('#app ontbreekt');
// A2 testfase: simulator standaard; ?adapter=ftms kiest expliciet echte trainer.
// Beide gaan via dezelfde Device Manager; spellen merken het verschil niet.
import { LogBuffer } from './services/logbuffer';
const logBuf = new LogBuffer(300);
const useFtms = new URLSearchParams(location.search).get('adapter') === 'ftms';
const adapter = useFtms
  ? new FtmsAdapter({ ble: new WebBluetoothLayer(), clock: systemClock, log: (l, m) => { logBuf.push(l, m); if (l !== 'info') console.warn('[ftms]', m); } })
  : new SimulatorAdapter();
if (!useFtms) void adapter.connect();
const registration = 'serviceWorker' in navigator && import.meta.env.PROD
  ? navigator.serviceWorker.register(new URL('sw.js', document.baseURI).pathname)
  : undefined;
void registration?.catch(error => console.warn('[pwa] Service worker registratie mislukt:',error));
openDb()
  .then(db => createApp({ root, games, adapter, db, logBuffer: logBuf }))
  .catch(e => {
    console.warn('[opslag] niet beschikbaar, app start zonder opslag:', e);
    return createApp({ root, games, adapter, logBuffer: logBuf });
  })
  .then(app => { attachDownloadCenter(app,registration); });
