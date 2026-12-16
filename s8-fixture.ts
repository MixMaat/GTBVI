// Visuele fixture (alleen voor screenshots, niet in de productie-build): drijft de ECHTE Sprint 8-module
// stap voor stap naar een gekozen toestand en toont de ECHTE weergave. Geen wijziging aan het spel.
import '../../src/ui/v1-stijl.css';
import sprint8 from '../../src/games/sprint8/game';
import { createSprint8View } from '../../src/ui/sprint8-view';
import { schaalVoor } from '../../src/games/sprint8/model';

const staat = new URLSearchParams(location.search).get('staat') ?? 'warm';
const lease = { active: true, setTargetPower() {}, setSimulation() {}, touch() {}, release() {} };
const ctx = {
  gameId: 'sprint8', clock: { now: () => 0 },
  device: { snapshot: () => ({ power: 0, cadence: 0, speed: null }), requestControl: () => lease },
  log: () => {},
} as never;
const scherm = document.getElementById('scherm')!;
const g = sprint8.create(ctx);
g.prepare({ kg: 75, ftp: 200, diff: 'normaal', mode: 'erg', schaal: schaalVoor(innerWidth, innerHeight), breedte: innerWidth });
g.start(0);
const view = createSprint8View({ ftp: 200, onStart() {} });
scherm.append(view.el);
// De niveau- en versnellingsknoppen komen in de app via de shell; hier nagebouwd (alleen voor de vergelijking).
const bed = document.createElement('div');
for (const t of ['▼ NIV', '▲ NIV']) { const b = document.createElement('button'); b.textContent = t; bed.append(b); }
view.plaatsBedieningsrij(bed);
(view.el.querySelector('.s8-start-knop') as HTMLButtonElement).click();

const veld = () => Object.fromEntries(g.hud().fields.map((f) => [f.key, f.value])) as Record<string, number | string | null>;
const stap = () => g.update(0.1, { power: 400, cadence: 100, speed: null, heartRate: null } as never);
const tot = (pred: (v: Record<string, number | string | null>) => boolean) => { let n = 0; while (!pred(veld()) && n++ < 300000) stap(); };
const verder = (sec: number) => { for (let i = 0; i < Math.round(sec / 0.1); i++) stap(); };

if (staat === 'warm') tot((v) => Number(v._el) >= 40);
if (staat === 'prep') tot((v) => v._fase === 'prep');
if (staat === 'sprint') { tot((v) => v._fase === 'sprint'); verder(12); }
if (staat === 'herstel') { tot((v) => v._fase === 'rest'); verder(25); }
if (staat === 'laatste') { tot((v) => v.ronde === 8 && v._fase === 'sprint'); verder(12); }
if (staat === 'cool') { tot((v) => v._fase === 'cool'); verder(40); }
view.update(g.hud().fields);
document.title = 'klaar:' + staat;
