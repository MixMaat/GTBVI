// Opstart. Spellen worden automatisch ontdekt; ongeldige spellen worden NIET geladen (zie registry).
import { createApp } from './app';
import { discover, buildRegistry } from './core/registry';
import { SimulatorAdapter } from './services/device/adapters/simulator';
import { FtmsAdapter } from './services/device/adapters/ftms';
import { WebBluetoothLayer } from './services/device/ftms/ble';
import { systemClock } from './core/clock';
import type { GameModule } from './types/game';
import { openDb } from './services/storage/db';

const modules = import.meta.glob('./games/*/game.ts', { eager: true }) as Record<string, { default: GameModule }>;
import { filterZichtbaar } from './games/zichtbaar';
const { games, issues } = buildRegistry(discover(filterZichtbaar(modules)));
for (const i of issues) console.warn(`[registry] ${i.gameFolder}: ${i.message}`);

const root = document.getElementById('app');
if (!root) throw new Error('#app ontbreekt');

// Standaard: de simulator (geen trainer nodig). Met ?adapter=ftms gebruikt de app de echte trainer.
// Beide gaan via dezelfde Device Manager; spellen merken het verschil niet.
import { LogBuffer } from './services/logbuffer';
// Eén logboek voor alle meldingen (ook van de Bluetooth-laag), zodat "Kopieer logboek" alles bevat.
const logBuf = new LogBuffer(300);
const useFtms = !(import.meta.env.DEV && new URLSearchParams(location.search).get('adapter') === 'simulator');
const adapter = useFtms
  ? new FtmsAdapter({ ble: new WebBluetoothLayer(), clock: systemClock, log: (l, m) => { logBuf.push(l, m); if (l !== 'info') console.warn('[ftms]', m); } })
  : new SimulatorAdapter();
// De simulator is altijd 'verbonden' (er is geen hardware). De echte trainer verbindt de gebruiker zelf.
if (!useFtms) void adapter.connect();
// Opslag (IndexedDB): profielen, ritten, eindscherm. Lukt het openen niet, dan draait de app zonder opslag
// en blijft alles werken behalve profielen en opslag.
openDb()
  .then((db) => createApp({ root, games, adapter, db, logBuffer: logBuf }))
  .catch((e) => {
    console.warn('[opslag] niet beschikbaar, app start zonder opslag:', e);
    createApp({ root, games, adapter, logBuffer: logBuf });
  });

// Offline werken en installeren: service worker met een relatief pad (werkt onder /GTBVI/).
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register(new URL('sw.js', document.baseURI).pathname).catch(() => { /* geen offline, app werkt gewoon */ });
}
