// HARDWARE-TESTPAGINA (niet onderdeel van de spellen). Open ftms-check.html op je telefoon of pc
// (Chrome/Edge, https) om de echte trainer te testen met verbinden, ERG, SIM, stoppen en verbreken.
import { DeviceManager } from '../services/device/manager';
import { FtmsAdapter } from '../services/device/adapters/ftms';
import { WebBluetoothLayer } from '../services/device/ftms/ble';
import { systemClock } from '../core/clock';

const log = (msg: string) => {
  const el = document.getElementById('log');
  if (el) el.textContent = `${new Date().toLocaleTimeString('nl-NL')}  ${msg}\n` + el.textContent;
};

const adapter = new FtmsAdapter({
  ble: new WebBluetoothLayer(),
  clock: systemClock,
  log: (_l, m) => log(m),
});
const device = new DeviceManager({ adapter, clock: systemClock, log: (_l, m) => log(m) });
let lease: ReturnType<DeviceManager['requestControl']> = null;

const $ = (id: string) => document.getElementById(id) as HTMLButtonElement;
const show = (id: string, text: string) => { const el = document.getElementById(id); if (el) el.textContent = text; };

device.onState?.((s: string) => show('state', `Status: ${s}`));
adapter.onConnection((s) => show('state', `Status: ${s}`));
adapter.onError((e) => log(`FOUT (${e.kind}): ${e.message}`));
adapter.onSensors((s) => {
  show('power', s.power === null ? 'Vermogen: —' : `Vermogen: ${s.power} W`);
  show('cad', s.cadence === null ? 'Cadans: —' : `Cadans: ${Math.round(s.cadence)} rpm`);
  show('speed', s.speed === null ? 'Snelheid: —' : `Snelheid: ${s.speed.toFixed(1)} km/u`);
});

$('connect').onclick = async () => {
  try { await device.connect(); log('verbonden'); }
  catch (e) { log('verbinden mislukt: ' + String(e)); }
};
$('erg150').onclick = () => {
  lease = lease?.active ? lease : device.requestControl('hardware-check', 'erg');
  if (!lease) return log('geen besturing (trainer niet verbonden of bezet)');
  lease.setTargetPower(150); log('ERG 150 W verstuurd');
};
$('erg250').onclick = () => {
  lease = lease?.active ? lease : device.requestControl('hardware-check', 'erg');
  if (!lease) return log('geen besturing');
  lease.setTargetPower(250); log('ERG 250 W verstuurd');
};
$('sim3').onclick = () => {
  lease = lease?.active ? lease : device.requestControl('hardware-check', 'sim');
  if (!lease) return log('geen besturing');
  lease.setSimulation(3); log('SIM 3 % verstuurd');
};
$('stop').onclick = () => { lease?.release(); lease = null; log('gestopt (veilige stand)'); };
$('disc').onclick = async () => { await device.disconnect(); log('verbroken'); };
