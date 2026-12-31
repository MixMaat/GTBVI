// GTBVI 2.0.1: source-anchored patch. Run at repository root after extracting.
// This file only edits the named source files, and checks ALL anchors before writing.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
if (args.some(arg => arg !== '--check')) throw Error('Gebruik: node scripts/apply-traffic-ui.mjs [--check]');
const dryRun = args.includes('--check');
const root = process.cwd();
const path = name => resolve(root, name);
const staged = new Map();
const originals = new Map();
const requiredNew = ['src/ui/oncoming-traffic.ts','src/ui/recent-dialogue.ts','src/ui/ride-controls-large.css'];
const marker = "import './ui/ride-controls-large.css';";
const read = file => readFileSync(path(file), 'utf8');
function load(file) {
  if (!staged.has(file)) {
    const source = read(file);
    originals.set(file, source);
    staged.set(file, source.replace(/\r\n/g, '\n'));
  }
  return staged.get(file);
}
function change(file, anchor, replacement) {
  const source = load(file);
  const i = source.indexOf(anchor);
  if (i < 0 || source.indexOf(anchor, i + anchor.length) >= 0) {
    throw Error(`Anker ontbreekt of is niet uniek in ${file}: ${anchor.slice(0,120)}`);
  }
  staged.set(file, source.slice(0,i) + replacement + source.slice(i+anchor.length));
}
function before(file, anchor, addition) { change(file, anchor, addition + anchor); }
function after(file, anchor, addition) { change(file, anchor, anchor + addition); }

function preparePatch() {
  const pkg = JSON.parse(read('package.json'));
  if (pkg.name !== 'gtb-v2' || pkg.version !== '2.0.1') throw Error(`Verwacht GTBVI 2.0.1, gevonden ${pkg.name} ${pkg.version}. Geen bronbestanden gewijzigd.`);
  for (const name of requiredNew) if (!existsSync(path(name))) throw Error(`Bestand ontbreekt: ${name}. Pak de ZIP eerst uit in de repo.`);
  if (read('src/app.ts').includes(marker)) throw Error('Deze patch lijkt al toegepast. Controleer git diff; voer hem niet opnieuw uit.');

  // Existing traffic simulation. Rare service vehicles are a cosmetic variant of
  // the existing spawn stream. Normal kinds, random calls and bag order stay intact.
  const traffic = 'src/shared/road-traffic.ts';
  after(traffic, "import { civilianIds, civilianVehicles, type CivilianId } from '../ui/civilian-vehicles';", "\nimport type { RenderContext } from '../types/game';");
  after(traffic, '  kind: CivilianId; bottom: number;', "\n  service?: 'car' | 'bearcat'; lights?: boolean; age?: number;");
  change(traffic, 'export function trafficWidth(car: TrafficCar): number { return civilianVehicles[car.kind].width; }', `export function trafficWidth(car: TrafficCar): number {
  return car.service === 'bearcat' ? 220 : car.service === 'car' ? 190 : civilianVehicles[car.kind].width;
}
/** Shared rendering for all roads, using the existing sprite geometry. */
export function paintRoadVehicle(rc: Pick<RenderContext, 'sprite' | 'rect'>, car: TrafficCar, x: number, bottom: number, scale: number, left: boolean): void {
  const v = civilianVehicles[car.kind];
  if (!car.service) {
    rc.sprite?.(car.kind, x, bottom, v.width * (v.ground - v.top) / 1536 * scale, left, car.angle);
    return;
  }
  const height = trafficWidth(car) * (car.service === 'bearcat' ? 606 / 1536 : 1 / 2.35) * scale;
  const phase = car.lights ? car.age ?? 0 : undefined;
  const drawn = rc.sprite?.(car.service, x, bottom, height, left, car.angle, phase, true);
  // The Bearcat already has a separate lights layer. The regular car uses
  // the same small roof-light treatment as the existing pursuit renderer.
  if (drawn && car.service === 'car' && phase !== undefined) {
    const blink = Math.floor(phase * 7) % 2;
    const y = bottom - height * .91;
    rc.rect(x - 12 * scale, y - 3 * scale, 11 * scale, 6 * scale, blink ? '#ff304f' : '#a9eaff');
    rc.rect(x + scale, y - 3 * scale, 11 * scale, 6 * scale, blink ? '#a9eaff' : '#168cff');
  }
}`);
  after(traffic, '    car.angle = (car.angle + own / 5 / .34) % (2 * Math.PI);', '\n    if (car.service) car.age = (car.age ?? 0) + dt;');
  change(traffic, '  state.cars.push({ kind, x: -civilianVehicles[kind].width / 2, desiredKmh, speedKmh: desiredKmh, angle: 0, bottom: 284 + random() * 14 });', `  const service: TrafficCar['service'] = state.serial % 48 === 0 ? 'bearcat' : state.serial % 12 === 0 ? 'car' : undefined;
  const car: TrafficCar = { kind, x: 0, desiredKmh, speedKmh: desiredKmh, angle: 0, bottom: 284 + random() * 14 };
  if (service) {
    car.service = service;
    car.lights = service === 'bearcat' ? state.serial % 96 === 48 : state.serial % 24 === 12;
    car.age = 0;
  }
  car.x = -trafficWidth(car) / 2;
  state.cars.push(car);`);
  change(traffic, '  return cars.map(car=>({...car,x:car.x+roadDelta+car.speedKmh/3.6*5*seconds,angle:(car.angle+car.speedKmh/3.6/.34*seconds)%(2*Math.PI)}));', `  return cars.map(car=>({...car,x:car.x+roadDelta+car.speedKmh/3.6*5*seconds,angle:(car.angle+car.speedKmh/3.6/.34*seconds)%(2*Math.PI),...(car.service ? {age:(car.age??0)+seconds} : {})}));`);

  // Add an optional independent wheel angle for the cosmetic police traffic.
  // All existing pursuit calls keep their current wheel-clock behavior.
  const sprites = 'src/ui/sprites.ts';
  change(sprites, 'wheelAngle: number, lightPhase?: number): boolean {', 'wheelAngle: number, lightPhase?: number, independentWheelMotion = false): boolean {');
  change(sprites, 'const angle = motion + Math.min(250, Math.max(0, performance.now()-vehicleLast))*vehicleSpeed/3600/0.65;', 'const angle = independentWheelMotion ? wheelAngle : motion + Math.min(250, Math.max(0, performance.now()-vehicleLast))*vehicleSpeed/3600/0.65;');
  change(sprites, 'appearance?: CyclistId, lightPhase?: number): boolean {', 'appearance?: CyclistId, lightPhase?: number, independentWheelMotion = false): boolean {');
  change(sprites, 'drawVehicle(g,id,height,wheelAngle,lightPhase)', 'drawVehicle(g,id,height,wheelAngle,lightPhase,independentWheelMotion)');
  const types = 'src/types/game.ts';
  change(types, 'wheelAngle?: number, lightPhase?: number): boolean;', 'wheelAngle?: number, lightPhase?: number, independentWheelMotion?: boolean): boolean;');

  // Preserve the explicitly configured closed-arena exceptions from 2.0.1.
  // Only service vehicles that belong to oncoming traffic share this filter;
  // actual police pursuers must remain visible.
  const rc = 'src/ui/render-context.ts';
  change(rc, 'sprite: (id, x, y, height, left, wheelAngle, lightPhase) => {', 'sprite: (id, x, y, height, left, wheelAngle, lightPhase, independentWheelMotion) => {');
  change(rc, "if (isCivilian(id) && (game === 'speed' || game === 'achtervolging' || game === 'ftp-test')) {", "if ((isCivilian(id) || (independentWheelMotion && (id === 'car' || id === 'bearcat'))) && (game === 'speed' || game === 'achtervolging' || game === 'ftp-test')) {");
  change(rc, "? rider : undefined, lightPhase) : false;", "? rider : undefined, lightPhase, independentWheelMotion) : false;");

  // Existing traffic modes: preserve the mirrored direction and the existing lane.
  const vlucht = 'src/games/vluchten/render.ts';
  change(vlucht, "import { civilianVehicles } from '../../ui/civilian-vehicles';\nimport { type TrafficCar } from './traffic';", "import { paintRoadVehicle, trafficWidth, type TrafficCar } from './traffic';");
  change(vlucht, `    const v = civilianVehicles[car.kind];
    if (car.x + v.width / 2 <= 0 || car.x - v.width / 2 >= W) continue;`, `    const width = trafficWidth(car);
    if (car.x + width / 2 <= 0 || car.x - width / 2 >= W) continue;`);
  change(vlucht, '    rc.sprite?.(car.kind, mirror(car.x), car.bottom, v.width * (v.ground - v.top) / 1536, true, car.angle);', '    paintRoadVehicle(rc, car, mirror(car.x), car.bottom, 1, true);');
  const precision = 'src/shared/precision-traffic.ts';
  change(precision, "import { newTraffic, stepTraffic, coastTraffic } from './road-traffic';\nimport { civilianVehicles } from '../ui/civilian-vehicles';", "import { newTraffic, stepTraffic, coastTraffic, trafficWidth, paintRoadVehicle } from './road-traffic';");
  change(precision, `        const v=civilianVehicles[car.kind];
        if (car.x+v.width/2<=0 || car.x-v.width/2>=720) continue;
        rc.sprite?.(car.kind,360-car.x/2,135+(car.bottom-284)*.5,v.width*(v.ground-v.top)/1536*.5,true,car.angle);`, `        const width=trafficWidth(car);
        if (car.x+width/2<=0 || car.x-width/2>=720) continue;
        paintRoadVehicle(rc,car,360-car.x/2,135+(car.bottom-284)*.5,.5,true);`);

  // New coverage: single-player Sprint 8 (left-facing player) and Eigen Route.
  const sprint = 'src/ui/sprint8-view.ts';
  after(sprint, "import { drawScenery } from './scenery';", "\nimport { createOncomingTraffic, roadTrafficAllowed } from './oncoming-traffic';");
  after(sprint, '  let laatsteVelden: Map<string, unknown> = new Map();', '\n  const traffic = createOncomingTraffic();');
  before(sprint, '    // start- en finishlijn (geblokte band)', "    if (roadTrafficAllowed(sceneryPreference('sprint8'))) traffic.draw(g, w, ty, ty+th, true);\n");
  after(sprint, '      race.hidden = false;\n      // De canvasbuffer blijft 1280x720; CSS schaalt hem naar het scherm.', '\n      if (roadTrafficAllowed(sceneryPreference(\'sprint8\'))) traffic.sync(Number(v.get(\'_el\') ?? 0), Number(v.get(\'_D\') ?? 0), canvas.width);');
  change(sprint, 'for (const r of regels.slice(-1))', 'for (const r of regels.slice(-2))');

  const route = 'src/ui/route-ride-view.ts';
  after(route, "import { drawScenery } from './scenery';", "\nimport { createOncomingTraffic, roadTrafficAllowed } from './oncoming-traffic';\nimport { showRecentDialogue } from './recent-dialogue';");
  after(route, "  const environment = sceneryPreference('route');", '\n  const traffic = createOncomingTraffic();');
  change(route, "      if (drawScenery(ctx,640,h,Math.round(h*95/180),Math.round(h*160/180),sceneryTravelOffset('route',x*2),false,environment)) drawSprite(ctx,'player',220,Math.round(h*151/180),Math.round(h*.4),false,0,rider);", `      const roadTop = Math.round(h*95/180), roadBottom = Math.round(h*160/180);
      if (drawScenery(ctx,640,h,roadTop,roadBottom,sceneryTravelOffset('route',x*2),false,environment)) {
        if (roadTrafficAllowed(environment)) traffic.draw(ctx,640,roadTop,roadBottom,false);
        drawSprite(ctx,'player',220,Math.round(h*151/180),Math.round(h*.4),false,0,rider);
      }`);
  after(route, "      x = Number(get('_x') ?? 0);", "\n      if (roadTrafficAllowed(environment)) traffic.sync(Number(get('_rideElapsed') ?? 0), x*2, scene.width);");
  change(route, "    bericht.textContent = Number(get('_done'))", "    showRecentDialogue(bericht, Number(get('_done'))");
  change(route, "'🎙️ Geniet van de route.']);", "'🎙️ Geniet van de route.']));");

  // New coverage: both existing riding multiplayer views; traffic is local-only.
  const mpSprint = 'src/ui/multiplayer-sprint.ts';
  after(mpSprint, "import { drawScenery } from './scenery';", "\nimport { createOncomingTraffic, roadTrafficAllowed } from './oncoming-traffic';\nimport { showRecentDialogue } from './recent-dialogue';");
  after(mpSprint, '  const dialogue = new DynamicDialogue();', '\n  const traffic = createOncomingTraffic();');
  change(mpSprint, 'if(liveLine.textContent!==line)liveLine.textContent=line;', 'showRecentDialogue(liveLine,line);');
  change(mpSprint, '    offset += dt*scenerySpeed(rpm,sprint);', '    const roadDelta = dt*scenerySpeed(rpm,sprint); offset += roadDelta;');
  before(mpSprint, '      const front=640-150*(379/384-.5);', `      if(roadTrafficAllowed(environment)) {
        if(raw>=0 && phase.label!=='Afgelopen') traffic.advance(dt,roadDelta,w);
        traffic.draw(g,w,ty,ty+th,true);
      }
`);
  const mpChase = 'src/ui/multiplayer-chase.ts';
  after(mpChase, "import { drawScenery } from './scenery';", "\nimport { createOncomingTraffic } from './oncoming-traffic';\nimport { showRecentDialogue } from './recent-dialogue';");
  before(mpChase, ' const dialogue=new DynamicDialogue();', ' const traffic=createOncomingTraffic();\n');
  change(mpChase, "sceneryTravelOffset('vluchten',offset),false,sceneryPreference('vluchten'));const gap=", `sceneryTravelOffset('vluchten',offset),false,sceneryPreference('vluchten'));if(!state.winner&&!state.aborted&&now()>=room.startsAt!)traffic.advance(dt,rpm/90*120*dt,1280);else if(caught&&rate>0)traffic.coast(dt*rate,lossRpm/90*120*dt*rate,1280);traffic.draw(g,1280,310,560,false);const gap=`);
  change(mpChase, ' chat.textContent=state.aborted?', ' showRecentDialogue(chat,state.aborted?');
  change(mpChase, "say('steady',['🎙️ De afstand blijft ongeveer gelijk.']);", "say('steady',['🎙️ De afstand blijft ongeveer gelijk.']));");
  change(mpChase, "chat.textContent='📢 Verbinding onderbroken.';", "showRecentDialogue(chat,'📢 Verbinding onderbroken.');");

  // Remaining dialogue views: keep only the current and previous distinct messages.
  const ftp = 'src/ui/ftp-view.ts';
  after(ftp, "import { DynamicDialogue, measured } from '../core/dynamic-dialogue';", "\nimport { showRecentDialogue } from './recent-dialogue';");
  change(ftp, "chat.textContent=phase==='busted'?", "showRecentDialogue(chat,phase==='busted'?");
  change(ftp, "'🎙️ Blijf gecontroleerd rijden. Stop bij je fysieke grens.']);", "'🎙️ Blijf gecontroleerd rijden. Stop bij je fysieke grens.']));");
  const app = 'src/app.ts';
  after(app, "import './ui/menu-adaptive.css';", "\nimport './ui/ride-controls-large.css';\nimport { showRecentDialogue } from './ui/recent-dialogue';");
  change(app, "if (chat) chat.textContent = vluchtDialogue(String(val('_bericht') ?? ''));", "if (chat) showRecentDialogue(chat, vluchtDialogue(String(val('_bericht') ?? '')));");
  change(app, 'if (communication.textContent !== message) communication.textContent = message;', 'showRecentDialogue(communication, message);');
}

try {
  preparePatch();
  console.log(`Alle bronankers gevonden in ${staged.size} bestanden.`);
  if (dryRun) console.log('Controlemodus: geen bestaande bronbestanden gewijzigd.');
  else {
    const written = [];
    try {
      for (const [file, text] of staged) {
        const original = originals.get(file);
        // Preserve the line-ending convention of the working copy.
        const output = original.includes('\r\n') ? text.replace(/\n/g,'\r\n') : text;
        if (read(file) !== original) throw Error(`Bestand veranderde tijdens de controle: ${file}`);
        writeFileSync(path(file), output, 'utf8');
        written.push(file);
      }
    } catch (error) {
      for (const file of written.reverse()) writeFileSync(path(file), originals.get(file), 'utf8');
      throw error;
    }
    console.log('Patch toegepast. Controleer git diff en voer npm run typecheck uit.');
  }
  for (const file of staged.keys()) console.log('  ' + file);
} catch (error) {
  console.error('Patch niet toegepast:', error.message);
  process.exitCode = 1;
}
