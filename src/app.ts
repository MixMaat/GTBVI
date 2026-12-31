import { studioLinks } from './ui/studio-links';
import { gameRules } from './ui/game-rules-data';
import { trainingCreator } from './ui/training-creator';
import { trainingModule } from './services/training/module';
import { environmentPicker } from './ui/environment-picker';
import { vaultPreviewScreen } from './ui/vault-preview';
import { GameCues } from './services/audio/game-cues';
// App-shell: koppelt router, overlays, Device Manager, GameSession, opslag en scherm-wake-lock.
// Geen spelkennis hier. Spellen krijgen alleen hun contract; alles wat het scherm betreft staat hier.
//
// Ritstatussen (fase 6, B1):
//   lopend     - de rit draait; trainer besturen; scherm aanhouden (wake lock)
//   gepauzeerd - door de gebruiker, door de achtergrond of door verlies van de trainer.
//                NOOIT automatisch hervat: de gebruiker drukt op Hervat.
//   beëindigd  - normaal beëindigen (afgemaakt, opgeslagen volgens de opslagregel)
//   afgebroken - bewust afgebroken (opgeslagen als afgebroken, mits >= 10 s)
// Een tijdelijke Bluetooth-onderbreking of het verbergen van de pagina wist nooit de ritgegevens.
import './ui/v1-stijl.css';
import './ui/premium.css';
import { CHASE_VIEW, renderFrame } from './ui/render-context';
import './ui/chase-layout.css';
import { riderId, riderIds, riderBadge, riderLabel } from './ui/rider-choice';
import { bustedFrame, BUSTED_CUE_S } from './shared/busted-motion';
import { preloadSprites, setPlayerCadence, setVehicleSpeed, spriteLoop } from './ui/sprites';
preloadSprites();
import { lobbyScreen } from './ui/lobby-screen';
import { historyDashboard } from './ui/history-dashboard';
import { Router, type Screen } from './core/router';
import { Overlays } from './core/overlays';
import { GameSession } from './core/session';
import { systemClock, type Clock } from './core/clock';
import { DeviceManager } from './services/device/manager';
import type { TrainerAdapter } from './services/device/adapters/adapter';
import type { GameModule, GameResult, HudModel } from './types/game';
import { Repo } from './services/storage/db';
import {
  saveRide, listProfiles, createProfile, deleteProfile, setActiveProfile, getActiveProfileId,
  saveDraft, loadDraft, clearDraft, draftToResult,
  type Profile, type RideRecord, type RideDraft,
} from './services/storage/rides';
import { buildTcx } from './services/share/tcx';
import { addRideMetrics, withoutFinalAwards, createResultCard, resultPng, shareResultFile, type ResultReason } from './ui/ride-result';
import { ScreenWakeLock, browserWakeLockApi, type WakeLockApi } from './services/wakelock/wakelock';
import { AudioEngine } from './services/audio/engine';
import { LogBuffer } from './services/logbuffer';
import { createRouteScreens } from './ui/routes-screens';
import { createRouteRideModule } from './services/routes/ritmodule';
import { profileRepo } from './services/storage/rides';
import { ftpMuziekIntensiteit } from './games/ftp-test/model';
import { createFtpView } from './ui/ftp-view';
import { vluchtDialogue } from './ui/dialogue-profiles';
import { createSprint8View } from './ui/sprint8-view';
import { bouwSprint8Resultaat } from './ui/sprint8-resultaat';
import { s8Intensiteit, type Fase } from './games/sprint8/model';
import { klimIntensiteit } from './services/routes/ritmodel';
import { createRouteRideView, type RouteRideView } from './ui/route-ride-view';
import type { RouteDef } from './services/routes/types';
import { HeartRateSource } from './services/device/hr/hr-source';
import { WebBluetoothLayer, type BleLayer } from './services/device/ftms/ble';
import { listRides } from './services/storage/rides';
import './ui/game-rules.css';
import './ui/menu-standard.css';
import './ui/game-standard.css';
import './ui/responsive-a.css';
import './ui/menu-adaptive.css';
import './ui/ride-controls-large.css';
import { showRecentDialogue } from './ui/recent-dialogue';
import { createTrainingScene } from './ui/training-scene';

export interface AppOptions {
  readonly root: HTMLElement;
  readonly games: readonly GameModule[];
  readonly adapter: TrainerAdapter;
  readonly clock?: Clock;
  readonly log?: (level: 'info' | 'warn' | 'error', msg: string) => void;
  /** Gedeeld logboek. Wordt door de app (main.ts) ook aan de Bluetooth-laag gegeven, zodat alle meldingen erin komen. */
  readonly logBuffer?: LogBuffer | undefined;
  /** Tijdsinterval van de spellus (ms). null = niet automatisch (tests roepen loopTick() zelf aan). */
  readonly loopMs?: number | null;
  /** Opslag. Zonder database: geen profielen of concept-ritten; eindscherm blijft beschikbaar. */
  readonly db?: IDBDatabase;
  /** Wake Lock injecteren (tests). Standaard: de browser-API, of geen (fallback). */
  readonly wakeLockApi?: WakeLockApi | undefined;
  /** Audio-engine (fase 7). Standaard: de browser-audio. Tests geven een nepcontext mee. */
  readonly audio?: AudioEngine | undefined;
  /** Bluetooth-laag voor de hartslagband (tests geven een nepband mee). */
  readonly hrLayer?: BleLayer | undefined;
}

export interface App {
  readonly router: Router;
  readonly overlays: Overlays;
  readonly device: DeviceManager;
  readonly session: GameSession;
  loopTick(): void;
  shutdown(): void;
}

let sessionCounter = 0;

/** Samenvatting van een beëindigde rit, voor het eindscherm. */
interface Summary {
  readonly title: string;
  readonly result: GameResult;
  readonly completed: boolean;
  readonly reason?: ResultReason;
  readonly replay?: () => void;
  saved?: string;
  record?: boolean;
}

const LABELS: Record<string, string> = {
  time: 'TIJD', distance: 'AFSTAND', speed: 'SNELHEID', power: 'VERMOGEN', pctFtp: '% FTP', cadence: 'CADANS',
  grade: 'HELLING', gear: 'VERSNELLING', avgPower: 'GEM. VERMOGEN', maxPower: 'MAX. VERMOGEN', kj: 'ARBEID',
  gap: 'VOORSPRONG', stars: 'STERREN', energy: 'ENERGIE', adrenaline: 'ADRENALINE', rookbom: 'ROOKBOM', bericht: 'POLITIEMELDING',
  wkg: 'VERMOGEN/KG', heartRate: 'HARTSLAG',
};

/**
 * Spelgebonden shell-beleid (v2-besluit). Spellen zonder entry houden het bestaande gedrag.
 * - pauze: heeft het spel een handmatige pauzeknop?
 * - achtergrond: 'afbreken' = sessie afbreken bij verbergen/vergrendelen; 'pauze' = pauzeren, trainer vrijgeven.
 * - verlies: 'afbreken' = sessie afbreken bij verbindingsverlies; 'pauze' = pauzeren.
 */
type SpelBeleid = { readonly pauze: boolean; readonly achtergrond: 'afbreken' | 'pauze'; readonly verlies: 'afbreken' | 'pauze' };
const SPEL_BELEID: Readonly<Record<string, SpelBeleid>> = {
  'speed': { pauze: true, achtergrond: 'pauze', verlies: 'afbreken' },
  'achtervolging': { pauze: true, achtergrond: 'pauze', verlies: 'afbreken' },
  'training-creator': { pauze: true, achtergrond: 'pauze', verlies: 'afbreken' },
  'ftp-test': { pauze: false, achtergrond: 'afbreken', verlies: 'afbreken' },
  'sprint8': { pauze: false, achtergrond: 'afbreken', verlies: 'afbreken' },
  'vluchten': { pauze: true, achtergrond: 'pauze', verlies: 'afbreken' },
};
function beleidVoor(id: string | undefined): SpelBeleid | undefined {
  return id === undefined ? undefined : SPEL_BELEID[id];
}

const PAUSE_TEXT: Record<'gebruiker' | 'achtergrond' | 'trainer', string> = {
  gebruiker: 'Rit gepauzeerd. Druk op Hervat om verder te rijden.',
  achtergrond: 'Rit gepauzeerd omdat de app op de achtergrond was. Druk op Hervat om verder te rijden.',
  trainer: 'Rit gepauzeerd: de verbinding met de trainer is weggevallen. Verbind de trainer en druk op Hervat.',
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

/** "mm:ss" of "h:mm:ss" -> seconden (zoals de HUD die toont). */
function parseClock(s: string): number {
  const parts = s.split(':').map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n))) return 0;
  return parts.reduce((acc, n) => acc * 60 + n, 0);
}

export function createApp(opts: AppOptions): App {
  const clock = opts.clock ?? systemClock;
  const logBuf = opts.logBuffer ?? new LogBuffer(300);
  const baseLog = opts.log ?? ((level: 'info' | 'warn' | 'error', msg: string) => { if (level !== 'info') console.warn(`[gtb] ${msg}`); });
  const log = (level: 'info' | 'warn' | 'error', msg: string): void => { logBuf.push(level, msg); baseLog(level, msg); };
  const overlays = new Overlays(opts.root);
  const device = new DeviceManager({ adapter: opts.adapter, clock, log });
  const hrSource = new HeartRateSource({ ble: opts.hrLayer ?? new WebBluetoothLayer(), clock, log });
  device.attachHeartRate(hrSource);
  const router = new Router(opts.root);
  const menuLifetime = new AbortController();
  // ROUTE RIJDEN (Fase B): routekiezer en routedetail. Starten van een route volgt in Fase C.
  const routeScreens = createRouteScreens({ router, overlays, db: opts.db, onRide: (r) => beginRouteRide(r), profileId: () => activeProfile?.id, rules:()=>rulesButton('route'), signal:menuLifetime.signal });
  let activeView: RouteRideView | null = null;
  let activeRouteId: string | null = null;
  const rides = opts.db ? new Repo<RideRecord, string>(opts.db, 'rideHistory') : null;
  let installPrompt: (Event & { prompt(): Promise<unknown> }) | null = null;
  const onInstallPrompt = (event: Event) => {
    event.preventDefault();
    installPrompt = event as Event & { prompt(): Promise<unknown> };
    for (const button of opts.root.querySelectorAll<HTMLButtonElement>('button.gtb-mode-button')) {
      if (button.textContent === 'INSTALLEER GTB VI') button.hidden = false;
    }
  };
  window.addEventListener('beforeinstallprompt', onInstallPrompt);
  const wake = new ScreenWakeLock(opts.wakeLockApi ?? browserWakeLockApi());
  const audio = opts.audio ?? new AudioEngine();
  let radioEl: HTMLElement | null = null;
  let radioTimer: ReturnType<typeof setTimeout> | null = null;

  let session = makeSession();
  let activeProfile: Profile | null = null;
  let activeGame: GameModule | null = null;
  let draftInfo: RideDraft | null = null;
  let rideId = '';
  let rideStartedAt = 0;
  const celebrations = new Map<HTMLDivElement, ReturnType<typeof setTimeout>>();
  let countdownAt = 0;
  let countdownEl: HTMLDivElement | null = null;
  let pauseReason: 'gebruiker' | 'achtergrond' | 'trainer' | null = null;
  let gameCanvas: HTMLCanvasElement | null = null;
  let trainingScene: ReturnType<typeof createTrainingScene> | null = null;
  let hudEl: HTMLElement | null = null;
  let pauseEl: HTMLElement | null = null;
  let bustedResultButton: HTMLButtonElement | null = null;
  let replayRide: (() => void) | undefined;
  let pendingSummary: Summary | null = null;
  let pendingSave: Promise<void> = Promise.resolve();
  // Voorkomt dat uitgestelde opslagcallbacks na shutdown nog een gesloten IndexedDB gebruiken.
  let shuttingDown = false;
  let lastDraftT = -Infinity;
  let lastWakeTryT = -Infinity;
  let simLastEmit = -Infinity;
  const simState = { power: 200, cadence: 100, ftp: 200 };
  const currentFtp = () => opts.adapter.kind === 'simulator' ? simState.ftp : activeProfile?.ftp ?? 200;

  function makeSession(): GameSession {
    sessionCounter += 1;
    return new GameSession({ device, clock, log, sessionId: `session-${sessionCounter}` });
  }

  // ---------- profielen en concept-rit ----------
  async function refreshProfile(): Promise<void> {
    if (!opts.db) return;
    const id = await getActiveProfileId(opts.db);
    const all = await listProfiles(opts.db);
    activeProfile = all.find((p) => p.id === id) ?? all[0] ?? null;
    draftInfo = await loadDraft(opts.db);
  }

  // ---------- schermen ----------
  const wantedArtwork = (id: string): string | null => {
    const files: Record<string, string> = {
      speed: new URL('./assets/wantedride/speed.webp', import.meta.url).href,
      achtervolging: new URL('./assets/wantedride/achtervolging.webp', import.meta.url).href,
      vluchten: new URL('./assets/wantedride/vluchten.jpg', import.meta.url).href,
      sprint8: new URL('./assets/wantedride/sprint8.jpg', import.meta.url).href,
      'ftp-test': new URL('./assets/wantedride/ftp.jpg', import.meta.url).href,
      'training-creator': new URL('./assets/wantedride/training.webp', import.meta.url).href,
      route: new URL('./assets/wantedride/eigen-route.jpg', import.meta.url).href,
      settings: new URL('./assets/wantedride/instellingen.jpg', import.meta.url).href,
      profile: new URL('./assets/wantedride/profile.webp', import.meta.url).href,
      history: new URL('./assets/wantedride/history.webp', import.meta.url).href,
      'kluis-vermogen': new URL('./assets/wantedride/kluis-vermogen.webp', import.meta.url).href,
      'kluis-cadans': new URL('./assets/wantedride/kluis-cadans.webp', import.meta.url).href,
      'kluis-combinatie': new URL('./assets/wantedride/kluis-combinatie.webp', import.meta.url).href,
      home: new URL('./assets/wantedride/title.jpg', import.meta.url).href,
    };
    return files[id] ?? null;
  };



  const vaultOptions = { audio, rider:()=>activeProfile?.rider, ftp:()=>currentFtp(), sample:()=>device.snapshot(),
    now:()=>clock.now(), onDisconnect:(fn:()=>void)=>device.onDisconnect(fn) };
  const vaultPower = vaultPreviewScreen(() => void router.pop(), {...vaultOptions,lease:()=>device.requestControl('vault-power','sim'),
    onFinish:(result,reason)=>finishVault(result,reason,'OPEN DE KLUIS · VERMOGEN',()=>openVault(vaultPower))});
  const vaultCadence = vaultPreviewScreen(() => void router.pop(), {...vaultOptions,mode:'cadence',lease:()=>device.requestControl('vault-cadence','erg'),
    onFinish:(result,reason)=>finishVault(result,reason,'OPEN DE KLUIS · CADANS',()=>openVault(vaultCadence))});
  const vaultCombination = vaultPreviewScreen(() => void router.pop(), {...vaultOptions,mode:'combination',lease:()=>device.requestControl('vault-combination','sim'),
    onFinish:(result,reason)=>finishVault(result,reason,'OPEN DE KLUIS · COMBINATIE',()=>openVault(vaultCombination))});
  function openVault(screen:Screen<void>):void {
    if(session.isActive||closingGame)return;
    if (device.connection!=='connected'){overlays.toast('Verbind eerst je trainer.',4000);return;}
    if (opts.db&&!activeProfile){overlays.toast('Maak eerst een profiel aan.',3000);void router.push(profileScreen,undefined);return;}
    router.push(screen,undefined);
  }
  function finishVault(result:GameResult,reason:ResultReason,title:string,replay:()=>void):void {
    if (shuttingDown||router.currentId!==result.gameId) return;
    const sum:Summary={title,result:addRideMetrics(result),completed:reason==='finished',reason,replay};
    const key=`vault-ride-${result.startedAt}-${++sessionCounter}`;
    closingGame=true;
    void persist(sum,key,null).then(()=>{
      if(!shuttingDown&&router.currentId===result.gameId)router.replace(summaryScreen({...sum,saved:sum.saved??''}),undefined);
    }).finally(()=>{closingGame=false;});
  }
  const vaultChoice: Screen<void> = { id:'vault-choice', mount(){
    const page=el('section','screen game-choice'); page.append(el('p','gtb-kicker','KIES JE SPEELWIJZE'),el('h2','gtb-choice-title','OPEN DE KLUIS · COMBINATIE'));const choices=el('div','gtb-choice-grid');page.append(choices);
    for(const [label,detail,action] of [
      ['ALLEEN SPELEN','Vermogen en cadans',()=>{if(device.connection!=='connected'){overlays.toast('Verbind eerst je trainer.',4000);return;}openVault(vaultCombination);}],
      ['CO-OP','Samen de kluis kraken',()=>openLobby('vault-coop')],
      ['1 VS 1','Kraker tegen bewaker',()=>openLobby('vault-versus')]
    ] as const){const wrap=el('div','gtb-choice-option');const b=el('button',`gtb-choice-card ${label==='ALLEEN SPELEN'?'gtb-choice-solo':'gtb-choice-multi'}`);const icon=el('span','gtb-choice-icon');if(label==='ALLEEN SPELEN'){const image=el('img','gtb-choice-artwork');image.src=wantedArtwork('kluis-combinatie')??'';image.alt='';icon.append(image);}else{icon.classList.add('gtb-choice-placeholder');icon.dataset.icon=label==='CO-OP'?'2P':'1V1';icon.setAttribute('aria-hidden','true');}b.append(icon,el('span',undefined,label));b.onclick=action;wrap.append(b,el('small','gtb-choice-help',detail),rulesButton(label==='CO-OP'?'vault-coop':label==='1 VS 1'?'vault-versus':'vault-combination'));choices.append(wrap);}
    const back=el('button','gtb-back','TERUG');back.onclick=()=>void router.pop();page.append(back);return page;
  }};
  const studioScreen: Screen<void> = { id: 'studio', mount() {
    const p = el('section', 'screen game-choice studio-info');
    p.append(el('h2', undefined, 'GTBVI STUDIO'), el('p', undefined, 'Maak je eigen training of route.'));
    for (const [title, body] of [
      ['KaartRoute', 'Teken een route op OpenStreetMap en bereken het hoogteprofiel. Internet is nodig voor kaarten, routes en hoogtegegevens.'],
      ['Eigen Route', 'Combineer segmenten met een lengte en helling tot je eigen parcours.'],
      ['Training', 'Combineer ERG (% FTP) en SIM (helling %) met een duur per segment.'],
      ['Opslaan en fietsen', 'Kies Opslaan in GTBVI in Studio. Open daarna Eigen Route of Training in de game. Bij dezelfde browseropslag wordt het bestand automatisch geïmporteerd. JSON exporteren en importeren blijft altijd mogelijk.'],
      ['Offline en installeren', 'Open de online Studio en kies App installeren (op iOS: Deel, Zet op beginscherm). Na installatie werken de handmatige editors offline. Een los HTML-bestand werkt ook offline, maar deelt niet betrouwbaar opslag met de game. Gebruik dan JSON.']
    ]) { p.append(el('h3', undefined, title), el('p', undefined, body)); }
    studioLinks(p, 'map');
    const back = el('button', undefined, 'TERUG'); back.onclick = () => void router.pop(); p.append(back); return p;
  }};

  const homeScreen: Screen<void> = {
    id: 'home',
    mount() {
      const page = el('section', 'screen home gtb-home');
      const top = el('header', 'gtb-top');
      const brand = el('div', 'gtb-brand');
      const titleArt = el('img', 'gtb-title-art');
      titleArt.src = wantedArtwork('home') ?? '';
      titleArt.alt = 'Grand Theft Bike VI';
      brand.append(titleArt);
      brand.append(el('p', 'gtb-tagline', 'TRAP. ONTSNAP. WIN.'));
      top.append(brand);
      top.append(el('p', 'version gtb-version', `VERSIE ${__APP_VERSION__}`));
      page.append(top);
      const full = el('button','gtb-mode-button gtb-home-fullscreen','⛶ VOLLEDIG SCHERM');
      full.hidden = !document.documentElement.requestFullscreen;
      full.onclick = () => { void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(()=>overlays.toast('Volledig scherm niet beschikbaar.')); };
      page.append(full);

      const profileBar = el('div', 'gtb-profilebar profile');
      const profileText = activeProfile
        ? `${activeProfile.name}  ·  ${activeProfile.kg} kg  ·  FTP ${activeProfile.ftp} W`
        : (opts.db ? 'MAAK EERST EEN PROFIEL AAN' : 'SIMULATIEMODUS');
      if (activeProfile?.photo) { const avatar = el('img', 'gtb-avatar'); avatar.src = activeProfile.photo; avatar.alt = ''; profileBar.append(avatar); }
      if (activeProfile) profileBar.append(riderBadge(activeProfile.rider));
      profileBar.append(el('span', undefined, profileText));
      if (opts.db) {
        const profileButton = el('button', 'gtb-small-button', activeProfile ? 'PROFIEL WISSELEN' : 'PROFIEL AANMAKEN');
        profileButton.addEventListener('click', () => void router.push(profileScreen, undefined));
        profileBar.append(profileButton);
      }
      page.append(profileBar);
      page.append(el('p', 'gtb-connection', `Trainer: ${device.connection}`));
      if (draftInfo && draftInfo.profileId === activeProfile?.id) page.append(draftBlock(draftInfo));

      page.append(el('h2', 'gtb-section-title', 'KIES JE SPEL'));
      const grid = el('div', 'gtb-game-grid game-list');
      const cards = [
        ...opts.games.map((g) => ({
          id: g.meta.id,
          title: g.meta.id === 'ftp-test' ? 'FTP RAMP TEST' : g.meta.title,
          sub: g.meta.id === 'vluchten' ? 'ONTKOM AAN DE POLITIE' : g.meta.id === 'sprint8' ? '8 korte, krachtige sprints' : g.meta.id === 'ftp-test' ? 'Bepaal je FTP' : g.meta.id === 'achtervolging' ? 'Volg de ander' : g.meta.id === 'speed' ? 'Blijf boven een minimum snelheid' : 'FIETS JE VRIJ',
          // Free Ride is niet opgenomen in de productie-allowlist (main.ts), maar blijft
          // beschikbaar voor expliciete ontwikkel-/testinstanties. Het heeft geen multiplayerkeuze.
          action: () => void (['vluchten', 'sprint8','ftp-test'].includes(g.meta.id) ? router.push(gameChoiceScreen(g), undefined) : openGame(g)),
        })),
        { id: 'route', title: 'ROUTE RIJDEN', sub: 'EIGEN ROUTE · RIJD JE EIGEN GPX-ROUTE', action: () => void router.push(routeScreens.picker, undefined) },
      ];
      cards.push({id:'training-creator',title:'TRAININGEN',sub:'Rijd je eigen programma',action:()=>void router.push(trainingCreator(router,(t,coach)=>{const module=trainingModule(t,coach);activeView?.dispose();activeView=null;activeGame=module;void beginRide(module,{});},()=>void router.push(rulesScreen('training-creator'),undefined),menuLifetime.signal),undefined)});
      const order = ['vluchten', 'sprint8', 'route', 'ftp-test','training-creator','achtervolging','speed'];
      cards.sort((a, b) => (order.indexOf(a.id)+1 || 99) - (order.indexOf(b.id)+1 || 99));
      for (const card of cards) {
        const button = el('button', `gtb-game-card gtb-${card.id}`);
        button.dataset.gameId = card.id;
        button.dataset.subtitle = card.sub;
        const icon = el('span', 'gtb-game-icon');
        const artwork = wantedArtwork(card.id);
        if (artwork) {
          const image = el('img', 'gtb-game-artwork'); image.src = artwork; image.alt = '';
          icon.append(image);
        }
        const copy = el('span', 'gtb-game-copy');
        copy.dataset.subtitle = card.sub;
        copy.append(el('strong', undefined, card.title.toUpperCase()));
        const arrow = el('span', 'gtb-arrow');
        button.append(icon, copy, arrow);
        button.addEventListener('click', card.action);
        grid.append(button);
      }
      page.append(grid);

      const kluisGrid = grid;
      for (const variant of ['vermogen', 'cadans', 'combinatie']) {
        const tile = el('button', 'gtb-game-card');
        tile.onclick=()=>{if(variant==='combinatie'){router.push(vaultChoice,undefined);return;}if(device.connection!=='connected'){overlays.toast('Verbind eerst je trainer.',4000);return;}router.push({id:'vault-setup',mount(){const p=el('section','screen game-choice');p.append(el('p','gtb-kicker','ALLEEN SPELEN'),el('h2','gtb-choice-title',`OPEN DE KLUIS · ${variant.toUpperCase()}`));const wrap=el('div','gtb-choice-option gtb-vault-setup');const art=el('img','gtb-vault-menu-art');art.src=wantedArtwork(`kluis-${variant}`)??'';art.alt='';const b=el('button','p','START');b.onclick=()=>openVault(variant==='cadans'?vaultCadence:vaultPower);wrap.append(art,el('p','gtb-choice-description',variant==='cadans'?'Kraak de cadanscode in ERG.':'Blijf in de vermogenszone in SIM.'),b,rulesButton(variant==='cadans'?'vault-cadence':'vault-power'));const back=el('button','gtb-back','← TERUG');back.onclick=()=>void router.pop();p.append(wrap,back);return p;}},undefined);};
        const icon = el('span', 'gtb-game-icon');
        const image = el('img', 'gtb-game-artwork'); image.src = wantedArtwork(`kluis-${variant}`) ?? ''; image.alt = '';
        icon.append(image);
        const copy = el('span', 'gtb-game-copy');
        copy.dataset.subtitle = variant==='combinatie'?'SOLO · CO-OP · 1V1':'SPEEL SOLO';
        copy.append(el('strong', undefined, variant.toUpperCase()));
        tile.append(icon, copy, el('span', 'gtb-arrow')); kluisGrid.append(tile);
      }
      page.append(el('h2', 'gtb-section-title', 'Mixmaat Studio'));
      const studioGrid = el('div', 'gtb-game-grid gtb-studio-grid');
      const studioTile = el('button', 'gtb-game-card');
      const studioIcon = el('span', 'gtb-game-icon');
      const studioArt = el('img', 'gtb-game-artwork'); studioArt.src = `${import.meta.env.BASE_URL}studio/icon-512.png`; studioArt.alt = '';
      studioIcon.append(studioArt); const studioCopy = el('span', 'gtb-game-copy'); studioCopy.dataset.subtitle = 'Maak je eigen training of route'; studioCopy.append(el('strong', undefined, 'GTBVI STUDIO')); studioTile.append(studioIcon, studioCopy);
      studioTile.onclick = () => router.push(studioScreen, undefined); studioGrid.append(studioTile);
      const mixmaatTile = el('button', 'gtb-game-card');
      const mixmaatIcon = el('span', 'gtb-game-icon');
      const mixmaatArt = el('img', 'gtb-game-artwork'); mixmaatArt.src = new URL('./assets/mixmaat-studio.webp', import.meta.url).href; mixmaatArt.alt = '';
      mixmaatIcon.append(mixmaatArt);
      const mixmaatCopy = el('span', 'gtb-game-copy'); mixmaatCopy.dataset.subtitle = 'Ontdek meer spellen'; mixmaatCopy.append(el('strong', undefined, 'MixMaat'));
      mixmaatTile.append(mixmaatIcon, mixmaatCopy); mixmaatTile.setAttribute('aria-label', 'MixMaat — Ontdek meer spellen (opent een nieuw tabblad)');
      mixmaatTile.onclick = () => { window.open('https://mixmaat.vercel.app/', '_blank', 'noopener,noreferrer'); };
      studioGrid.append(mixmaatTile);
      const playbookTile = el('button', 'gtb-game-card');
      const playbookIcon = el('span', 'gtb-game-icon');
      const playbookArt = el('img', 'gtb-game-artwork'); playbookArt.src = new URL('./assets/playbook.webp', import.meta.url).href; playbookArt.alt = '';
      playbookIcon.append(playbookArt);
      const playbookCopy = el('span', 'gtb-game-copy'); playbookCopy.dataset.subtitle = 'Ontdek alles van het spel'; playbookCopy.append(el('strong', undefined, 'Playbook'));
      playbookTile.append(playbookIcon, playbookCopy);
      playbookTile.setAttribute('aria-label', 'Playbook — Ontdek alles van het spel');
      playbookTile.onclick = () => {
        const url = new URL(`${import.meta.env.BASE_URL}playbook/index.html`, window.location.href);
        url.searchParams.set('adapter', opts.adapter.kind);
        window.location.assign(url.href);
      };
      studioGrid.append(playbookTile); page.append(studioGrid);
      page.append(el('h2', 'gtb-section-title', 'Instellingen'));
      const utility = el('nav', 'gtb-game-grid', undefined);
      const utilities: Array<{ id: string; label: string; action: () => void }> = [
        { id: 'profile', label: 'PROFIEL', action: () => void router.push(profileScreen, undefined) },
        { id: 'history', label: 'HISTORIE', action: () => void router.push(historyScreen, undefined) },
        { id: 'settings', label: 'INSTELLINGEN', action: () => void router.push(appSettingsScreen, undefined) },
      ];
      for (const item of utilities) {
        const b = el('button', 'gtb-game-card');
        const icon = el('span', 'gtb-game-icon');
        const art = wantedArtwork(item.id);
        if (art) { const image = el('img', 'gtb-game-artwork'); image.src = art; image.alt = ''; icon.append(image); }
        else { icon.textContent = item.id === 'profile' ? '👤' : '📊'; icon.classList.add('gtb-menu-emoji'); }
        icon.setAttribute('aria-hidden', 'true');
        const copy = el('span', 'gtb-game-copy');
        copy.append(el('strong', undefined, item.label));
        b.append(icon, copy); b.addEventListener('click', item.action); utility.append(b);
      }
      page.append(utility);
      const modeButton = el('button', 'gtb-mode-button', opts.adapter.kind === 'simulator' ? 'SIMULATOR UIT · ECHTE TRAINER' : 'SIMULATOR AAN');
      modeButton.addEventListener('click', () => {
        const url = new URL(location.href);
        if (opts.adapter.kind === 'simulator') url.searchParams.set('adapter', 'ftms');
        else url.searchParams.set('adapter', 'simulator');
        location.assign(url.href);
      });
      page.append(modeButton);
      const install = el('button', 'gtb-mode-button', 'INSTALLEER GTB VI');
      install.hidden = window.matchMedia?.('(display-mode: standalone), (display-mode: fullscreen)').matches ?? false;
      install.addEventListener('click', () => {
        const prompt = installPrompt;
        if (!prompt) { overlays.toast('Open in Chrome/Edge: menu → App installeren. Op iOS: Safari → Deel → Zet op beginscherm.', 7000); return; }
        installPrompt = null;
        void prompt.prompt().catch(() => overlays.toast('Gebruik het browsermenu om GTB VI te installeren.'));
      });
      page.append(install);
      page.append(el('p', 'gtb-footer', '© GRAND THEFT BIKE VI'));
      // In simulator mode exposeerbare testbediening op het startscherm; bij een echte trainer verborgen.
      if (opts.adapter.kind === 'simulator') {
        const simDetails = el('details', 'gtb-simulator-tools');
        simDetails.append(el('summary', undefined, 'Simulator bedienen'));
        simDetails.append(simulatorPanel());
        page.append(simDetails);
      }

      return page;
    },
  };

  const rulesScreen = (id:string): Screen<void> => ({id:'spelregels:'+id,mount(){const rule=gameRules[id]!;const page=el('section','screen game-rules-screen game-choice');page.append(el('p','gtb-kicker','SPELREGELS'),el('h2','gtb-choice-title',rule.title));for(const paragraph of rule.text.split(/\n+/).filter(Boolean))page.append(el('p',undefined,paragraph));const back=el('button','gtb-back','← TERUG');back.onclick=()=>void router.pop();page.append(back);return page;}});
  function rulesButton(id:string):HTMLButtonElement {const b=el('button','gtb-game-rules game-rules-button','Spelregels');b.onclick=()=>void router.push(rulesScreen(id),undefined);return b;}

  function openLobby(game: string, invite?: string): void {
    if (game !== 'sprint8' && game !== 'vluchten' && game !== 'vault-coop' && game !== 'vault-versus') return;
    router.push(lobbyScreen({ audio, game, name: activeProfile?.name ?? 'Speler', ftp: currentFtp(), rider: riderId(activeProfile?.rider),
      trainer: () => device.connection !== 'connected' ? 'none' : opts.adapter.kind === 'simulator' ? 'simulator' : 'real',
      lease: mode=>device.requestControl(game,mode), connect: () => device.connect(), sample: () => { const s = device.snapshot(); return s.power === null ? null : { power: s.power, cadence: s.cadence, speed: s.speed }; },
      ...(opts.adapter.kind === 'simulator' ? { simulator: simulatorPanel } : {}), back: () => void router.pop(), ...(invite ? { invite } : {}) }), undefined);
  }

  const gameChoiceScreen = (module: GameModule): Screen<void> => ({
    id: `spelkeuze:${module.meta.id}`,
    mount() {
      const page = el('section', 'screen game-choice');
      page.append(el('p', 'gtb-kicker', 'KIES JE SPEELWIJZE'));
      page.append(el('h2', 'gtb-choice-title', module.meta.title.toUpperCase()));
      page.append(el('p', 'gtb-choice-description', module.meta.description));
      const soloWrap = el('div', 'gtb-choice-option');
      const solo = el('button', 'gtb-choice-card gtb-choice-solo');
      const soloIcon = el('span', 'gtb-choice-icon');
      const choiceArtwork = wantedArtwork(module.meta.id);
      if (choiceArtwork) { const image = el('img', 'gtb-choice-artwork'); image.src = choiceArtwork; image.alt = ''; soloIcon.append(image); }
      // Houd de knoptekst exact; de toelichting staat erbuiten zodat bediening en tests
      // de actie eenduidig kunnen vinden via de zichtbare knopnaam.
      solo.append(soloIcon, el('span', undefined, module.meta.id==='ftp-test'?'▶ Start':'ALLEEN SPELEN'));
      solo.addEventListener('click', () => void openGame(module));
      soloWrap.append(solo, el('small', 'gtb-choice-help', 'Speel tegen de computer of train individueel'));
      const multiWrap = el('div', 'gtb-choice-option');
      const multi = el('button', 'gtb-choice-card gtb-choice-multi');
      multi.append(el('span', 'gtb-choice-placeholder', '1V1'), el('span', undefined, 'TEGEN ELKAAR'));
      multi.disabled = !['sprint8', 'vluchten'].includes(module.meta.id);
      multi.addEventListener('click', () => openLobby(module.meta.id));
      multiWrap.append(multi, el('small', 'gtb-choice-help', 'Speel met twee trainers op verschillende locaties'), el('em', 'gtb-choice-soon', multi.disabled ? 'BINNENKORT BESCHIKBAAR' : module.meta.id === 'sprint8' ? 'ONLINE WEDSTRIJD' : 'ONLINE WEDSTRIJD'));
      const choices=el('div','gtb-choice-grid');choices.append(soloWrap);if(module.meta.id!=='ftp-test')choices.append(multiWrap);page.append(choices);
      if(gameRules[module.meta.id])page.append(rulesButton(module.meta.id));
      if (module.meta.id === 'vluchten' || module.meta.id === 'sprint8' || module.meta.id === 'ftp-test') page.append(environmentPicker(module.meta.id)); // shared by solo and multiplayer where available
      const back = el('button', 'gtb-back', '← TERUG NAAR MENU');
      back.addEventListener('click', () => void router.pop()); page.append(back);
      return page;
    },
  });

  const appSettingsScreen: Screen<void> = {
    id: 'instellingen-app',
    mount() {
      const page = el('section', 'screen settings');
      page.append(el('h2', undefined, 'INSTELLINGEN'));
      page.append(el('h3', undefined, 'TRAINER & SENSOREN'), trainerPanel());
      page.append(el('h3', undefined, 'GELUID'));
      const mute = el('button', undefined, audio.isMuted ? 'GELUID AAN' : 'GELUID UIT'); mute.addEventListener('click', () => { audio.setMuted(!audio.isMuted); mute.textContent = audio.isMuted ? 'GELUID AAN' : 'GELUID UIT'; }); page.append(mute);
      const log = el('button', undefined, 'LOGBOEK KOPIËREN');
      log.addEventListener('click', () => void copyLog()); const advanced=el('details','gtb-menu-advanced'); advanced.append(el('summary',undefined,'Geavanceerd'),log); page.append(advanced);
      const back = el('button', undefined, '← TERUG');
      back.addEventListener('click', () => void router.pop()); page.append(back);
      return page;
    },
  };

  /** Een onafgemaakte rit van een eerdere sessie: nooit automatisch hervat (het spel is weg). */
  function draftBlock(d: RideDraft): HTMLElement {
    const box = el('div', 'draft');
    box.append(el('p', undefined, `Onafgemaakte rit gevonden: ${d.title}, ${Math.floor(d.elapsedS / 60)}:${String(Math.floor(d.elapsedS % 60)).padStart(2, '0')}, ${d.distanceKm.toFixed(2)} km.`));
    box.append(el('p', undefined, 'De rit kan niet meer worden hervat (de app is opnieuw gestart). Sla hem op als afgebroken of gooi hem weg.'));
    const save = el('button', undefined, 'OPSLAAN ALS AFGEBROKEN');
    save.addEventListener('click', async () => {
      if (!opts.db || !rides || !activeProfile) return;
      const out = await saveRide(rides, { sessionId: d.sessionId, profileId: d.profileId, title: d.title, result: draftToResult(d), completed: false, settings: {} });
      overlays.toast(out.saved ? 'Opgeslagen als afgebroken.' : `Niet opgeslagen: ${out.reason}.`, 3000);
      await clearDraft(opts.db);
      draftInfo = null;
      await router.setRoot(homeScreen, undefined);
    });
    const discard = el('button', undefined, 'WEGGOOIEN');
    discard.addEventListener('click', async () => {
      if (opts.db) await clearDraft(opts.db);
      draftInfo = null;
      await router.setRoot(homeScreen, undefined);
    });
    box.append(save, discard);
    return box;
  }

  function trainerPanel(): HTMLElement {
    const box = el('div', 'trainer');
    const status = el('p', 'trainer-status', `Trainer: ${device.connection} (${opts.adapter.kind})`);
    const row = el('div', 'row');
    const conn = el('button', undefined, 'TRAINER VERBINDEN');
    conn.addEventListener('click', async () => {
      try { await device.connect(); } catch (e) { overlays.toast(String(e instanceof Error ? e.message : e), 6000); }
      status.textContent = `Trainer: ${device.connection} (${opts.adapter.kind})`;
    });
    const disc = el('button', undefined, 'VERBREKEN');
    disc.addEventListener('click', async () => { await device.disconnect(); status.textContent = `Trainer: ${device.connection}`; });
    row.append(conn, disc);
    box.append(status, row);
    // Hartslagband (optioneel, eigen Bluetooth-verbinding)
    const hrRow = el('div', 'row');
    const hrBtn = el('button', undefined, hrSource.state === 'connected' ? 'HARTSLAGBAND VERBREKEN' : 'HARTSLAGBAND VERBINDEN');
    hrBtn.addEventListener('click', async () => {
      if (hrSource.state === 'connected') { hrSource.disconnect(); }
      else {
        try { await hrSource.connect(); } catch (e) { overlays.toast(e instanceof Error ? e.message : String(e), 6000); }
      }
      hrBtn.textContent = hrSource.state === 'connected' ? 'HARTSLAGBAND VERBREKEN' : 'HARTSLAGBAND VERBINDEN';
    });
    hrRow.append(hrBtn);
    box.append(hrRow);
    // Zoekmodus: alleen FTMS (standaard) of alle apparaten (terugval voor Zwift Ride)
    const adapterWithMode = opts.adapter as TrainerAdapter & { setDiscovery?: (m: 'ftms' | 'all') => void; discoveryMode?: 'ftms' | 'all' };
    if (adapterWithMode.setDiscovery) {
      const modeBtn = el('button', undefined, adapterWithMode.discoveryMode === 'all' ? 'ZOEK: ALLE APPARATEN (terugval)' : 'ZOEK: ALLEEN FTMS');
      modeBtn.addEventListener('click', () => {
        const next = adapterWithMode.discoveryMode === 'all' ? 'ftms' : 'all';
        adapterWithMode.setDiscovery!(next);
        modeBtn.textContent = next === 'all' ? 'ZOEK: ALLE APPARATEN (terugval)' : 'ZOEK: ALLEEN FTMS';
        overlays.toast(next === 'all' ? 'Zoeken toont nu alle Bluetooth-apparaten.' : 'Zoeken toont weer alleen FTMS-trainers.', 3000);
      });
      const advanced=el('details','gtb-menu-advanced');advanced.append(el('summary',undefined,'Bluetooth-zoekmodus'),modeBtn);box.append(advanced);
    }
    if (opts.adapter.kind === 'simulator') {const advanced=el('details','gtb-menu-advanced');advanced.append(el('summary',undefined,'Simulator bedienen'),simulatorPanel());box.append(advanced);}
    return box;
  }

  /** Simulator-bediening: de schuifwaarden worden door de spellus elke 0,5 s doorgestuurd. */
  function simulatorPanel(): HTMLElement {
    const box = el('div', 'sim');
    const pw = el('input'); pw.type = 'range'; pw.min = '0'; pw.max = '500'; pw.value = String(simState.power);
    const cad = el('input'); cad.type = 'range'; cad.min = '0'; cad.max = '130'; cad.value = String(simState.cadence);
    const lbl = el('p', undefined, `Simulator: vermogen ${simState.power} W · cadans ${simState.cadence} rpm`);
    const push = () => {
      simState.power = Number(pw.value);
      simState.cadence = Number(cad.value);
      emitSim();
      lbl.textContent = `Simulator: vermogen ${pw.value} W · cadans ${cad.value} rpm`;
    };
    pw.addEventListener('input', push); cad.addEventListener('input', push);
    const ftp = el('input'); ftp.type='number'; ftp.min='50'; ftp.max='600'; ftp.value=String(simState.ftp); ftp.addEventListener('change',()=>{simState.ftp=Math.max(50,Math.min(600,Number(ftp.value)||200));ftp.value=String(simState.ftp);});
    box.append(lbl, el('label', undefined, 'FTP (W, volgende sessie)'), ftp, el('label', undefined, 'Vermogen'), pw, el('label', undefined, 'Cadans'), cad);
    return box;
  }

  function emitSim(): void {
    (opts.adapter as TrainerAdapter & { emit?: (s: { power: number; cadence?: number }) => void }).emit?.({ power: simState.power, cadence: simState.cadence });
    simLastEmit = clock.now();
  }

  const profileScreen: Screen<void> = {
    id: 'profiel',
    mount() {
      const s = el('section', 'screen profile-form');
      s.classList.add('gtb-siren-menu');
      s.append(el('h2', undefined, 'KIES JE PROFIEL'));
      const existing = el('div', 'gtb-profile-list');
      let editing: Profile | undefined;
      let photo: string | undefined;
      let photoBusy = false;
      s.append(existing);
      const db = opts.db;
      if (db) void listProfiles(db).then((profiles) => {
        if (!profiles.length) existing.append(el('p', undefined, 'Nog geen profielen.'));
        for (const profile of profiles) {
          const button = el('button', undefined, `${profile.name} · ${profile.kg} kg · FTP ${profile.ftp} W${profile.id === activeProfile?.id ? ' · ACTIEF' : ''}`);
          button.addEventListener('click', async () => {
            try {
              await setActiveProfile(db, profile.id);
              await refreshProfile();
              await router.setRoot(homeScreen, undefined);
            } catch (e) { overlays.toast(String(e), 3500); }
          });
          const row = el('div', 'gtb-profile-row');
          if (profile.photo) { const avatar = el('img', 'gtb-avatar'); avatar.src = profile.photo; avatar.alt = ''; row.append(avatar); }
          const edit = el('button', undefined, 'BEWERKEN');
          edit.addEventListener('click', () => { if (photoBusy) return; editing = profile; choice.value=riderId(profile.rider); updateRider(); name.value = profile.name; kg.value = String(profile.kg); ftp.value = String(profile.ftp); maxHr.value = String(profile.maxHr ?? ''); restHr.value = String(profile.restHr ?? ''); photo = profile.photo; preview.hidden = !photo; preview.src = photo ?? ''; heading.textContent = 'PROFIEL BEWERKEN'; removeProfile.hidden = false; });
          row.append(riderBadge(profile.rider), button, edit); existing.append(row);
        }
      }).catch((e) => overlays.toast(String(e), 3500));
      const choice = el('select'); choice.setAttribute('aria-label','Jouw fietser');
      for (const id of riderIds) { const option=el('option',undefined,riderLabel(id)); option.value=id; choice.append(option); }
      const riderPreview=el('div'); const updateRider=()=>riderPreview.replaceChildren(riderBadge(choice.value)); choice.onchange=updateRider; updateRider();
      const heading = el('h2', 'gtb-profile-editor-heading', 'NIEUW PROFIEL'); s.append(heading);
      const name = el('input'); name.placeholder = 'Naam'; name.maxLength = 30;
      const kg = el('input'); kg.type = 'number'; kg.placeholder = 'Gewicht (kg)'; kg.value = '75';
      const ftp = el('input'); ftp.type = 'number'; ftp.placeholder = 'FTP (W)'; ftp.value = '200';
      const maxHr = el('input'); maxHr.type = 'number'; maxHr.placeholder = 'Maximale hartslag (optioneel)';
      const restHr = el('input'); restHr.type = 'number'; restHr.placeholder = 'Rusthartslag (optioneel)';
      const upload = el('input'); upload.type = 'file'; upload.accept = 'image/*'; upload.setAttribute('aria-label', 'Profielfoto uploaden');
      const preview = el('img', 'gtb-avatar'); preview.alt = 'Profielfoto'; preview.hidden = true;
      const removePhoto = el('button', undefined, 'FOTO VERWIJDEREN');
      removePhoto.addEventListener('click', () => { if (photoBusy) return; photo = undefined; preview.hidden = true; preview.removeAttribute('src'); upload.value = ''; });
      const fresh = el('button', undefined, 'NIEUW PROFIEL');
      fresh.addEventListener('click', () => { if (photoBusy) return; editing = undefined; choice.value='player'; updateRider(); photo = undefined; name.value = ''; kg.value = '75'; ftp.value = '200'; maxHr.value = ''; restHr.value = ''; upload.value = ''; preview.hidden = true; preview.removeAttribute('src'); heading.textContent = 'NIEUW PROFIEL'; removeProfile.hidden = true; });
      upload.addEventListener('change', async () => {
        const file = upload.files?.[0]; if (!file || photoBusy) return;
        photoBusy = true; save.disabled = true;
        try {
          if (file.size > 20 * 1024 * 1024) throw new Error('Kies een afbeelding kleiner dan 20 MB.');
          const bitmap = await createImageBitmap(file);
          try { const canvas = document.createElement('canvas'); canvas.width = canvas.height = 256; const ctx = canvas.getContext('2d'); if (!ctx) throw new Error('Foto verwerken niet mogelijk.'); const side = Math.min(bitmap.width, bitmap.height); ctx.drawImage(bitmap, (bitmap.width-side)/2, (bitmap.height-side)/2, side, side, 0, 0, 256, 256); photo = canvas.toDataURL('image/jpeg', .85); preview.src = photo; preview.hidden = false; } finally { bitmap.close(); }
        } catch (e) { overlays.toast(String(e), 3500); } finally { photoBusy = false; save.disabled = false; }
      });
      const save = el('button', 'p', 'OPSLAAN');
      const removeProfile = el('button', undefined, 'PROFIEL VERWIJDEREN');
      removeProfile.hidden = true;
      removeProfile.addEventListener('click', async () => {
        if (!db || !editing || photoBusy || save.disabled || overlays.modalOpen) return;
        const target = editing;
        if (!await overlays.modal({ title: "Profiel verwijderen?", text: `Profiel ${target.name} definitief verwijderen, inclusief alle bijbehorende ritten en een eventuele concept-rit?`, yesLabel: "VERWIJDEREN", noLabel: "ANNULEREN" })) return;
        photoBusy = true; save.disabled = true; removeProfile.disabled = true;
        try {
          await deleteProfile(db, target.id);
          await refreshProfile();
          await router.setRoot(homeScreen, undefined);
        } catch (e) { overlays.toast(String(e), 3500); }
        finally { photoBusy = false; save.disabled = false; removeProfile.disabled = false; }
      });
      const back = el('button', undefined, '← Terug');
      save.addEventListener('click', async () => {
        if (!opts.db) return;
        try {
          const p = await createProfile(opts.db, { name: name.value, rider: riderId(choice.value), kg: Number(kg.value), ftp: Number(ftp.value), ...(photo ? { photo } : {}), ...(maxHr.value ? { maxHr: Number(maxHr.value) } : {}), ...(restHr.value ? { restHr: Number(restHr.value) } : {}) }, editing);
          await setActiveProfile(opts.db, p.id);
          await refreshProfile();
          await router.setRoot(homeScreen, undefined);
        } catch (e) { overlays.toast(e instanceof Error ? e.message : String(e), 3500); }
      });
      back.addEventListener('click', () => void router.pop());
      s.append(fresh, name, el('label',undefined,'JOUW FIETSER'), choice, riderPreview, kg, ftp, maxHr, restHr, preview, upload, removePhoto, save, removeProfile, back);
      return s;
    },
  };

  /** Instellingen van een spel (meta.settings), daarna starten. */
  const settingsScreen = (module: GameModule): Screen<void> => ({
    id: `instellingen:${module.meta.id}`,
    mount() {
      const s = el('section', 'screen settings');
      s.append(el('h2', undefined, module.meta.title.toUpperCase()));
      s.append(el('p', undefined, module.meta.description));
      const values: Record<string, string | number> = {};
      const conditional = module.meta.id==='achtervolging'||module.meta.id==='speed';
      const durationControls: HTMLElement[] = [];
      const updateDuration=()=>{for(const node of durationControls)node.hidden=conditional&&values.mode==='Survival';};
      for (const f of module.meta.settings?.schema ?? []) {
        values[f.key] = f.default;
        const label=el('label', undefined, f.label);s.append(label);
        if(conditional&&f.key==='duration')durationControls.push(label);
        if (f.type === 'choice') {
          const sel = el('select');
          for (const opt of f.options) { const o = el('option', undefined, opt); o.value = opt; sel.appendChild(o); }
          sel.value = f.default;
          sel.setAttribute('aria-label',f.label);sel.addEventListener('change', () => { values[f.key] = sel.value; updateDuration(); });
          s.append(sel);if(conditional&&f.key==='duration')durationControls.push(sel);
        }
      }
      updateDuration();
      if(module.meta.id==='achtervolging'||module.meta.id==='speed') s.append(environmentPicker(module.meta.id),rulesButton(module.meta.id));
      const start = el('button', 'p', '▶ Start');
      const back = el('button', undefined, '← Terug');
      start.addEventListener('click', () => void beginRide(module, values));
      back.addEventListener('click', () => void router.pop());
      s.append(start, back);
      return s;
    },
  });

  /**
   * Spelscherm. Knoppen: Terug (vraagt bevestiging, pauzeert niet vanzelf), Stop (beëindigen),
   * Pauze/Hervat, Afbreken, en de knoppen van het spel. Het pauzepaneel toont waarom de rit stilstaat.
   */
  const gameScreen = (module: GameModule): Screen<void> => ({
    id: `game:${module.meta.id}`,
    mount() {
      const s = el('section', module.meta.id === 'vluchten' ? 'screen game vlucht-game' : 'screen game');
      s.dataset.spel = module.meta.id;
      bustedResultButton = null;
      const stop = el('button', 'stop abort', 'Stop');
      if (!session.isActive && module.meta.id==='sprint8') stop.textContent='← Terug';
      stop.addEventListener('click', () => askStop());
      const pauseBtn = el('button', 'pause-toggle', '⏸ Pauze');
      pauseBtn.addEventListener('click', () => (session.state === 'paused' ? void resumeRide() : pauseRide('gebruiker')));
      if (beleidVoor(module.meta.id)?.pauze === false) pauseBtn.hidden = true;   // FTP-test en Sprint 8: geen pauze
      gameCanvas = el('canvas');
      // Vluchten tekent in een vaste 720x440-scène. De oude 360x240-buffer sneed
      // de fietser, weg en verhaalmelding onderin volledig af.
      const generic = ['speed','achtervolging','training-creator','free-ride'].includes(module.meta.id);
      gameCanvas.width = module.meta.id === 'vluchten' ? CHASE_VIEW.width : generic ? 1080 : 360;
      if (module.meta.id === 'training-creator') trainingScene = createTrainingScene(activeProfile?.rider);
      gameCanvas.height = module.meta.id === 'vluchten' ? CHASE_VIEW.height : module.meta.id === 'training-creator' ? 608 : generic ? 720 : 240;
      gameCanvas.setAttribute('aria-label', module.meta.id === 'vluchten' ? 'Animatie van de politieachtervolging' : 'Spelweergave');
      const controls = el('div', 'controls');
      for (const c of module.meta.controls ?? []) {
        const b = el('button', undefined, c.label);
        b.dataset.action = c.action;
        if (module.meta.id === 'vluchten' && c.action === 'bekijk-resultaat') {
          b.hidden = true; bustedResultButton = b; b.classList.add('gtb-busted-result');
        }
        if (module.meta.id === 'vluchten' && (c.action === 'adrenaline' || c.action === 'rookbom')) {
          const img = el('img');
          img.src = c.action === 'adrenaline' ? new URL('./assets/sprites/powerup-adrenaline.webp', import.meta.url).href : new URL('./assets/sprites/powerup-smoke.webp', import.meta.url).href;
          img.alt = ''; img.className = 'powerup-icon';
          b.textContent = c.action === 'adrenaline' ? 'ADRENALINE' : 'ROOKBOM';
          b.prepend(img);
        }
        b.addEventListener('click', () => c.action === 'bekijk-resultaat' ? showBustedResult() : session.control(c.action));
        controls.appendChild(b);
      }
      if (module.meta.id === 'vluchten') {
        const gearRow = el('div', 'rv-balk vlucht-gear');
        const down = controls.querySelector<HTMLButtonElement>('[data-action="gear-1"]');
        const up = controls.querySelector<HTMLButtonElement>('[data-action="gear+1"]');
        if (down && up) {
          down.setAttribute('aria-label', 'Lagere versnelling'); up.setAttribute('aria-label', 'Hogere versnelling');
          gearRow.append(down, el('span', 'rv-gbox', 'G 12'), up);
          controls.prepend(gearRow);
        }
      }
      if (['speed','achtervolging','ftp-test'].includes(module.meta.id)) {
        bustedResultButton = el('button', 'gtb-busted-result', 'BEKIJK RESULTAAT');
        bustedResultButton.type = 'button'; bustedResultButton.dataset.action = 'bekijk-resultaat';
        bustedResultButton.hidden = true;
        bustedResultButton.addEventListener('click', showBustedResult);
        controls.append(bustedResultButton);
      }
      pauseEl = el('div', 'pause-panel');
      pauseEl.hidden = true;
      hudEl = el('div', 'hud');
      const mute = el('button', 'mute', '🔊');
      mute.addEventListener('click', () => { audio.setMuted(!audio.isMuted); mute.textContent = audio.isMuted ? '🔇' : '🔊'; });
      const fullscreen = el('button', 'gtb-fullscreen', '⛶');
      fullscreen.title = 'Volledig scherm'; fullscreen.setAttribute('aria-label','Volledig scherm wisselen');
      fullscreen.hidden = !document.documentElement.requestFullscreen;
      fullscreen.addEventListener('click', () => { const task = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); void task.catch(() => overlays.toast('Volledig scherm niet beschikbaar.', 2500)); });
      const next = el('button', 'next', '⏭');
      next.addEventListener('click', () => showRadio(audio.nextTrack()));
      radioEl = el('div', 'radio');
      radioEl.hidden = true;
      // Een custom view hoort bij het spel en moet ook bij directe navigatie/herladen
      // beschikbaar zijn. Maak Sprint 8 hier zo nodig opnieuw aan; anders toont de shell
      // alleen het lege generieke canvas.
      if (module.meta.id === 'sprint8' && (!activeView || activeGame !== module)) {
        activeGame = module;
        activeView = createSprint8View({
          rider: riderId(activeProfile?.rider),
          ftp: currentFtp(),
          onStart: (diff, mode, schaal, breedte) => {
          if (opts.adapter.kind === 'ftms' && device.connection !== 'connected') {
            overlays.toast('Geen fietstrainer verbonden. Verbind eerst je trainer en probeer opnieuw.', 5000);
            return false;
          }
          void beginRide(module, { diff, mode, schaal, breedte });
          return true;
        },
          onGewonnen: () => celebrate('SPRINT GEWONNEN!', 'small'),
        });
      }
      const routeView = activeView;
      if (routeView && activeGame === module) {
        // ROUTE RIJDEN: knoppen bovenaan, het ritbeeld eronder, de versnelling onderaan (zoals v1)
        gameCanvas.hidden = true; if (hudEl) hudEl.hidden = true;
        routeView.plaatsKnoppen(['sprint8', 'ftp-test'].includes(module.meta.id) ? [stop] : [], ['sprint8', 'ftp-test'].includes(module.meta.id) ? [mute, next, fullscreen, radioEl] : [mute, next, fullscreen]);
        const navRij = el('div', 'rv-navknoppen');
        navRij.append(pauseBtn);
        if (!['sprint8', 'ftp-test'].includes(module.meta.id)) navRij.append(stop);
        // Separate back action only on the Sprint 8 setup, not during the ride.
        if(module.meta.id==='sprint8'){const back=el('button','s8-setup-back','← Terug');back.onclick=()=>{if(!session.isActive)void router.pop();};routeView.el.querySelector('.s8-start')?.append(back);}
        routeView.plaatsBedieningsrij(controls);
        if (module.meta.id === 'ftp-test' && bustedResultButton) routeView.el.querySelector('.mw-scene')?.append(bustedResultButton);
        if (module.meta.id === 'route-ride') routeView.el.querySelector('.rv-profile-wrap')?.append(radioEl);
        s.append(routeView.el, navRij, ...(['sprint8', 'ftp-test', 'route-ride'].includes(module.meta.id) ? [] : [radioEl]), pauseEl, gameCanvas, hudEl);   // beeld, dan navigatie onderaan
      } else if (module.meta.id === 'vluchten') {
        s.classList.add('chase-layout');
        const header = el('div', 'vlucht-header');
        const left = el('div', 'vlucht-left');
        const nav = el('div', 'vlucht-nav');
        const sirene = el('button', 'sirene-toggle', sireneMuted ? 'Sirene uit' : 'Sirene aan');
        sirene.setAttribute('aria-pressed', String(!sireneMuted));
        sirene.addEventListener('click', () => { sireneMuted = !sireneMuted; sirene.textContent = sireneMuted ? 'Sirene uit' : 'Sirene aan'; sirene.setAttribute('aria-pressed', String(!sireneMuted)); });
        nav.append(pauseBtn, stop, mute, next, fullscreen, sirene);
        left.append(el('h2', 'vlucht-title', 'VLUCHTEN'), nav, radioEl, el('div', 'vlucht-chat'));
        header.append(left, hudEl);
        const scene = el('div', 'vlucht-scene');
        const power = el('div', 'vlucht-power-overlay');
        power.hidden = true;
        power.append(el('strong', undefined, 'Power-up beschikbaar!'),
          el('span', undefined, 'Tik op ADRENALINE: 15% sneller in het spel; in SIM geleidelijk minder hellingsweerstand (15 s).'),
          el('span', undefined, 'Tik op ROOKBOM: politie 5 km/u langzamer en sterrenopbouw gepauzeerd (15 s).'));
        scene.append(gameCanvas, power);
        const verder = controls.querySelector<HTMLButtonElement>('[data-action="bekijk-resultaat"]');
        if (verder) scene.append(verder);
        s.append(header, scene, controls, pauseEl);
      } else {
        s.classList.add('gtb-generic-game');
        const nav = el('div', 'gtb-game-nav');
        nav.append(pauseBtn, stop, mute, next, fullscreen);
        const communication = el('div','gtb-communication','');
        communication.setAttribute('aria-label','Spelcommunicatie');
        s.append(el('h2','gtb-game-title',module.meta.title), hudEl, gameCanvas, communication, controls, nav, pauseEl, radioEl);
        if(module.meta.id==='training-creator'){ const profile=el('div','gtb-training-profile'); const segments=el('div','gtb-training-segments'); s.append(profile,segments); }
      }
      return s;
    },
    onLeave() { ruimSpelOp(); },
    canLeave() {
      if (!session.isActive) return true;
      finishRide('user', activeGame?.meta.id==='free-ride');
      // Router.pop is still busy during canLeave; let that pop finish first.
      setTimeout(()=>{if(!shuttingDown&&pendingSummary&&!closingGame)void showPendingSummary();},0);
      return true;
    },
  });

  /** Eindscherm voor elke beëindigde sessie, ook zonder database. */
  const summaryScreen = (sum: Summary & { saved: string }): Screen<void> => ({
    id: 'eindscherm',
    onLeave() { clearCelebrations(); },
    mount() {
      const s = el('section', 'screen summary');
      s.append(createResultCard(sum),el('p','saved',sum.saved));
      const actions=el('div','gtb-result-actions');
      const png=el('button','p','DELEN (PNG)'); png.disabled=true;
      let imageFile:File|null=null;
      void resultPng(sum).then(file=>{imageFile=file;png.disabled=!file;if(!file)png.title='PNG niet beschikbaar in deze browser';});
      png.onclick=()=>{if(imageFile)void shareResultFile(imageFile,sum.title).catch(()=>overlays.toast('Afbeelding kon niet worden gedeeld.',4000));};
      actions.append(png);
      if(sum.replay){const again=el('button',undefined,'OPNIEUW');again.onclick=()=>{void router.pop().then(left=>{if(left)sum.replay?.();});};actions.append(again);}
      if (sum.result.gameId === 'sprint8' && sum.completed) {
        // v1: viering en resultaatkaart "RESULTAAT" (specificatiescherm); andere spellen houden hun eindscherm
        celebrate('SPRINT 8 VOLTOOID!', 'big');
        const detail=bouwSprint8Resultaat(sum.result, {
          onShare: () => void shareRide(sum),
          onHome: () => void router.setRoot(homeScreen, undefined),
          datum: new Date(sum.result.startedAt).toLocaleDateString('nl-NL'),
          opgeslagen: sum.saved ?? '',
        });
        detail.querySelector('.s8-res-knoppen')?.remove();
        const details=el('details','gtb-result-details');details.append(el('summary',undefined,'Sprint 8 · rondeoverzicht'),detail);
        const tcx=el('button',undefined,'DEEL (TCX)');tcx.onclick=()=>void shareRide(sum);
        const home=el('button','p','NAAR HOOFDMENU');home.onclick=()=>void router.setRoot(homeScreen,undefined);
        actions.append(tcx,home);s.append(actions,details);
        return s;
      }
      if(sum.completed && sum.result.gameId==='training-creator'){audio.playEscape();celebrate('TRAINING VOLTOOID!');}
      const share = el('button', undefined, 'DEEL (TCX)');
      share.addEventListener('click', () => void shareRide(sum));
      const home = el('button', 'p', 'NAAR HOOFDMENU');
      home.addEventListener('click', () => void router.setRoot(homeScreen, undefined));
      const extra: HTMLElement[] = [];
      // FTP-test: groot resultaat bovenaan (v1: FTP-resultaat in het specificatiescherm)
      if (['vluchten','achtervolging','speed'].includes(sum.result.gameId) && sum.completed) {
        const escaped = sum.result.metrics.find(m=>m.name==='uitkomst')?.unit==='ESCAPED';
        const banner = el('div', `vlucht-einde ${escaped?'escaped':'busted'}`, escaped?(sum.result.gameId!=='vluchten'?'VOLTOOID!':'ESCAPED!'):'BUSTED!');
        if (sum.record && sum.saved.startsWith('Opgeslagen')) banner.append(el('small',undefined,'NIEUW PERSOONLIJK RECORD'));
        s.prepend(banner);
        if (escaped && !escapeCelebrated) { audio.playVluchtEffect('escaped'); celebrate(sum.result.gameId==='speed'?'SPEED VOLTOOID!':sum.result.gameId==='achtervolging'?'ACHTERVOLGING VOLTOOID!':'ESCAPED!', 'big'); }
      }
      const ftpGroot = sum.result.metrics.find((m) => m.name === 'FTP')?.value;
      if (sum.completed && ftpGroot !== undefined && sum.result.gameId === 'ftp-test') {
        const kop = el('div', 'ftp-res-groot');
        kop.append(el('div', 'ftp-res-lbl', 'FTP'), el('div', 'ftp-res-waarde', `${ftpGroot} W`));
        s.insertBefore(kop, s.firstChild);
      }
      // FTP-test: alleen bij een voltooide, geldige test; de gebruiker kiest zelf of de FTP wordt ingesteld
      const ftpNieuw = sum.result.metrics.find((m) => m.name === 'FTP')?.value;
      if (sum.completed && sum.result.gameId === 'ftp-test' && ftpNieuw !== undefined) {
        // v1: celebrate('finish') + SFX.escape bij het opslaan van een geldige FTP
        audio.playEscape();
        celebrate('FTP-TEST VOLTOOID!');
      }
      if (sum.completed && sum.result.gameId === 'ftp-test' && ftpNieuw !== undefined && opts.db && activeProfile) {
        const gebruik = el('button', 'p', 'GEBRUIK ALS FTP');
        gebruik.addEventListener('click', async () => {
          if (!opts.db || !activeProfile) return;
          const bijgewerkt = { ...activeProfile, ftp: ftpNieuw };
          await profileRepo(opts.db).put(bijgewerkt);
          activeProfile = bijgewerkt;
          overlays.toast(`FTP ingesteld op ${ftpNieuw} W.`, 3000);
        });
        extra.push(gebruik);
      }
      actions.append(share,...extra,home);
      s.append(actions);
      return s;
    },
  });

  async function shareRide(sum: { title: string; result: GameResult }): Promise<void> {
    const xml = buildTcx({ name: sum.title, startedAt: sum.result.startedAt, samples: sum.result.samples ?? [] });
    const file = new File([xml], `${sum.title.replace(/[^\w\- ]/g, '').replace(/ /g, '_')}.tcx`, { type: 'application/vnd.garmin.tcx+xml' });
    try {
      const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean; share?: (d: { files: File[]; title: string }) => Promise<void> };
      if (nav.canShare?.({ files: [file] }) && nav.share) { await nav.share({ files: [file], title: sum.title }); return; }
    } catch (e) { if ((e as { name?: string }).name === 'AbortError') return; }
    const a = el('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click();
  }

  // ---------- logboek kopiëren ----------
  async function copyLog(): Promise<void> {
    const txt = logBuf.text();
    try {
      await navigator.clipboard.writeText(txt);
      overlays.toast(`Logboek gekopieerd (${logBuf.size} regels).`, 3000);
    } catch {
      overlays.toast('Kopiëren mislukt. Het logboek staat in de console.', 4000);
      console.info(txt);
    }
  }

  // ---------- ritgeschiedenis ----------
  const fmtDur = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

  const historyScreen: Screen<void> = {
    id: 'historie',
    mount() {
      const s = el('section', 'screen history');
      s.append(el('h2', undefined, 'RITGESCHIEDENIS'));
      const back = el('button', 'gtb-back', '← Terug');
      back.addEventListener('click', () => void router.pop());
      const content = el('div', 'gtb-dashboard'); s.append(content,back);
      void (async () => {
        const profile = activeProfile;
        if (!rides || !profile) { content.append(el('p', undefined, 'Maak eerst een profiel aan.')); return; }
        try { const rows = await listRides(rides, profile.id); content.replaceWith(historyDashboard(rows, profile, r => void router.push(rideDetailScreen(r), undefined), wantedArtwork)); }
        catch { content.append(el('p', undefined, 'Historie kon niet worden geladen.')); }
      })();
      return s;
    },
  };

  const rideDetailScreen = (r: RideRecord): Screen<void> => ({
    id: `rit:${r.id}`,
    mount() {
      const s = el('section', 'screen ride-detail');
      s.append(el('h2', undefined, `${r.title.toUpperCase()} · ${r.status}`));
      s.append(el('p', undefined, new Date(r.startedAt).toLocaleString('nl-NL')));
      const table = el('table');
      table.append(...[['duur', `${fmtDur(r.durationS)}`], ...r.metrics.map((m) => [m.name, `${m.value.toFixed(m.unit === 'km' ? 2 : 0)} ${m.unit}`])].map(([k, v]) => {
        const tr = el('tr'); tr.append(el('td', undefined, k!), el('td', undefined, v!)); return tr;
      }));
      s.append(table);
      const share=el('button',undefined,'DELEN (PNG)');share.disabled=true;
      const data={title:r.title,result:{gameId:r.gameId,startedAt:r.startedAt,durationS:r.durationS,metrics:r.metrics,samples:r.samples},completed:r.status==='afgemaakt'};
      let file:File|null=null;void resultPng(data).then(f=>{file=f;share.disabled=!f;});
      share.onclick=()=>{if(file)void shareResultFile(file,r.title).catch(()=>overlays.toast('Afbeelding kon niet worden gedeeld.',4000));};
      s.append(share);
      const back = el('button', undefined, '← Terug');
      back.addEventListener('click', () => void router.pop());
      s.append(back);
      return s;
    },
  });

  // ---------- spelverloop ----------
  async function openGame(module: GameModule): Promise<void> {
    if (session.isActive || closingGame) return;
    if (session.state === 'closed') session = makeSession();
    clearCelebrations();
    countdownEl?.remove(); countdownEl = null;
    activeView?.dispose(); activeView = null; activeRouteId = null;
    activeGame = module;
    if (module.meta.id === 'sprint8') {
      // Sprint 8: eerst het v1-startscherm (logo, moeilijkheid, modus, START); de sessie start pas bij START
      activeView = createSprint8View({
          rider: riderId(activeProfile?.rider),
        ftp: currentFtp(),
        onStart: (diff, mode, schaal, breedte) => {
          if (opts.adapter.kind === 'ftms' && device.connection !== 'connected') {
            overlays.toast('Geen fietstrainer verbonden. Verbind eerst je trainer en probeer opnieuw.', 5000);
            return false;
          }
          void beginRide(module, { diff, mode, schaal, breedte });
          return true;
        },
        onGewonnen: () => celebrate('SPRINT GEWONNEN!', 'small'),
      });
      await router.push(gameScreen(module), undefined);
      return;
    }
    if (module.meta.id === 'ftp-test') {
      // FTP is uitsluitend solo: start direct via de bestaande countdown.
      if (opts.adapter.kind === 'ftms' && device.connection !== 'connected') {
        overlays.toast('Geen fietstrainer verbonden. Verbind eerst je trainer.', 5000);
        return;
      }
      activeView = createFtpView(riderId(activeProfile?.rider));
      await beginRide(module, {});
      return;
    }
    if (module.meta.settings) { await router.push(settingsScreen(module), undefined); return; }
    await beginRide(module, {});
  }

  /**
   * Opruimcontract: wordt bij elk verlaten van een spel uitgevoerd. Na dit moet er niets van het spel
   * meer zichtbaar, hoorbaar of lopend zijn. Geldt voor elk spel (Free Ride, ROUTE RIJDEN en later meer).
   * De trainerverbinding blijft bewust bestaan (die hoort bij de app, niet bij het spel).
   */
  function ruimSpelOp(): void {
    clearCelebrations();
    countdownEl?.remove(); countdownEl = null;
    activeView?.dispose(); activeView = null; activeRouteId = null;
    overlays.closeAll();
    audio.stopMusic(); audio.stopBusted();
    audio.frame({ intensity: 0, ambient: false, police: 0, now: clock.now() / 1000 });
    if (radioTimer !== null) { clearTimeout(radioTimer); radioTimer = null; }
    radioEl = null;
    gameCanvas = null; trainingScene = null; hudEl = null; pauseEl = null; bustedResultButton = null;
    void wake.release();
  }

  /** Radio-melding: de naam van het volgende nummer, drie seconden zichtbaar (v1: showRadio). */
  function showRadio(name: string): void {
    if (!radioEl || !name) return;
    radioEl.textContent = `📻 ${name}`;
    radioEl.hidden = false;
    if (radioTimer !== null) clearTimeout(radioTimer);
    if (!['sprint8','vluchten','route-ride'].includes(activeGame?.meta.id ?? '')) radioTimer = setTimeout(() => { if (radioEl) radioEl.hidden = true; radioTimer = null; }, 3000);
  }

  /** ROUTE RIJDEN: start de rit op een geselecteerde route. Zonder route geen rit. */
  function beginRouteRide(route: RouteDef): void {
    const module = createRouteRideModule(route);
    activeView?.dispose();
    activeView = createRouteRideView(route, riderId(activeProfile?.rider));
    activeRouteId = route.id;
    activeGame = module;
    void beginRide(module, {},()=>beginRouteRide(route));
  }

  async function beginRide(module: GameModule, values: Record<string, string | number>, replay?:()=>void): Promise<void> {
    // Audio moet binnen het klik-gebaar starten (Chrome autoplay); daarom al hier, vóór de eerste await.
    audio.init();
    if (opts.db && !activeProfile) { overlays.toast('Maak eerst een profiel aan.', 3000); await router.push(profileScreen, undefined); return; }
    // Elk spel dat trainerbesturing vereist, controleert de echte verbinding vóór het openen van een sessie.
    // Zo blijft de gebruiker op het startscherm en krijgt hij direct feedback; een refresh is niet nodig.
    if (module.meta.requires?.control && opts.adapter.kind === 'ftms' && device.connection !== 'connected') {
      overlays.toast(`Geen fietstrainer verbonden. Verbind eerst je trainer om ${module.meta.title} te starten.`, 5000);
      return;
    }
    if (session.isActive || closingGame) return;
    session = makeSession();
    lastVluchtEffect = 0;
    gameCues.reset();
    escapeCelebrated = false;
    bustedShown = false; bustedAt = 0; bustedCadence = 0; bustedSpeed = 0;
    powerReadySince = null;
    rideStartedAt = clock.now();
    rideId = `ride-${rideStartedAt}-${++sessionCounter}`;
    pauseReason = null;
    activeGame=module;
    replayRide=replay??(module.meta.id==='sprint8'?()=>void openGame(module):()=>{
      if(module.meta.id==='ftp-test')activeView=createFtpView(riderId(activeProfile?.rider));
      void beginRide(module,values);
    });
    const params = { ...values, kg: activeProfile?.kg ?? 75, ftp: currentFtp() };
    session.open(module, params);
    // Het FTP-scherm is al open (Start-knop): dan niet opnieuw op de stapel zetten
    if (router.currentId !== `game:${module.meta.id}`) await router.push(gameScreen(module), undefined);
    if(session.state!=='preparing'){closeFinishedGame();return;}
    countdownAt = clock.now() + 6000;
    session.beginCountdown(countdownAt);
    renderPause();
    countdownEl?.remove();
    countdownEl = el('div', 'gtb-start-countdown');
    opts.root.append(countdownEl);
    setPlayerCadence(0, false); setVehicleSpeed(0,false);
    setVehicleSpeed(Number(session.hud()?.fields.find(f => f.key === 'speed')?.value ?? 0), false);
    renderStartCountdown();
    audio.setPaused(false); audio.startMusic();
    if (radioEl) { radioEl.textContent = `📻 ${audio.radioName}`; radioEl.hidden = false; }                                   // v1: muziek start bij de Start-knop
    if (wake.takeUnsupportedNotice()) overlays.toast('Het scherm kan niet automatisch aanblijven. Zet de schermtime-out van je telefoon hoger.', 6000);
  }

  // ---------- pauzeren, hervatten, beëindigen, afbreken (B1) ----------

  /** Pauzeert de rit. Bewaart de actuele status. Hervat nooit vanzelf. */
  function pauseRide(reason: 'gebruiker' | 'achtergrond' | 'trainer'): void {
    if (session.state !== 'running') return;
    session.pause();
    pauseReason = reason;
    void wake.release();
    void saveCurrentDraft('gepauzeerd');
    audio.setPaused(true);
    renderPause();
  }

  /** Hervat na een gebruikersactie. Alleen als de trainer verbonden is (of bij de simulator). */
  async function resumeRide(): Promise<void> {
    if (session.state !== 'paused') return;
    if (opts.adapter.kind === 'ftms' && device.connection !== 'connected') {
      overlays.toast('Trainer is niet verbonden. Verbind de trainer en probeer opnieuw.', 4000);
      return;
    }
    session.resume();
    audio.setPaused(false);
    pauseReason = null;
    void wake.acquire();
    renderPause();
  }

  /** One explicit result action after the cinematic, never a partial/aborted ride. */
  function showBustedResult(): void {
    if (session.state !== 'running' || !bustedShown || clock.now()-bustedAt < BUSTED_CUE_S*1000) return;
    const id=activeGame?.meta.id;
    if (id === 'vluchten' || id === 'ftp-test') {
      session.control('bekijk-resultaat');
      if (hudNumber('_done') !== 1) return;
    } else if (id !== 'speed' && id !== 'achtervolging') return;
    finishRide('finished', true);
    closeFinishedGame();
  }

  function askStop(): void {
    if (!session.isActive) { void router.pop(); return; }
    finishRide('user', activeGame?.meta.id==='free-ride');
    closeFinishedGame();
  }

  function abortRide(reason: 'user' | 'disconnect'): void {
    finishRide(reason,false);
    closeFinishedGame();
  }

  /** A5: stop gives an end screen even before the first pedal stroke or without a valid score. */
  function finishRide(reason: ResultReason, completed: boolean): void {
    if (!session.isActive) return;
    overlays.closeAll();
    const beforeStart=session.state==='preparing'||session.state==='countdown';
    const gameId=activeGame?.meta.id??'onbekend';
    const title=activeGame?.meta.title??'Spel';
    const raw=session.finish(reason);
    clearCelebrations();
    countdownEl?.remove();countdownEl=null;
    audio.stopMusic();
    audio.frame({ intensity: 0, ambient: false, police: 0, now: clock.now() / 1000 });
    void wake.release();
    pauseReason=null;
    const validCompletion=completed&&!!raw&&!raw.partial&&!beforeStart;
    const result=addRideMetrics(beforeStart||!raw?{gameId,startedAt:rideStartedAt,durationS:0,metrics:[],partial:true}:validCompletion?raw:withoutFinalAwards(raw));
    pendingSummary={title,result,completed:validCompletion,reason,...(replayRide?{replay:replayRide}:{})};
    pendingSave=persist(pendingSummary).then(()=>clearCurrentDraft());
  }

  /** Slaat de rit op volgens de vaste regel (zie rides.ts). Zet de opslagstatus op het eindscherm. */
  async function persist(sum: Summary, key=rideId, routeId=activeRouteId): Promise<void> {
    if (!rides || !activeProfile) { sum.saved = 'Niet opgeslagen: geen profiel of opslag'; return; }
    try {
      if (['vluchten','achtervolging','speed'].includes(sum.result.gameId) && sum.completed) {
        const metric = (name: string) => sum.result.metrics.find(m=>m.name===name);
        const previous = await listRides(rides, activeProfile.id);
        const comparable = previous.filter(r=>r.gameId===sum.result.gameId && r.status==='afgemaakt' && r.id!==key &&
          r.metrics.find(m=>m.name==='spelvariant')?.value===metric('spelvariant')?.value &&
          r.metrics.find(m=>m.name==='moeilijkheid')?.unit===metric('moeilijkheid')?.unit);
        const recordKey=sum.result.gameId!=='vluchten'?'overleving':'score';
        sum.record = (metric(recordKey)?.value ?? 0) > Math.max(-1,...comparable.map(r=>r.metrics.find(m=>m.name===recordKey)?.value ?? 0));
      }
      const out = await saveRide(rides, { sessionId: key || `ride-${sum.result.startedAt}`, profileId: activeProfile.id, title: sum.title, result: sum.result, completed: sum.completed, settings: {}, routeId: routeId ?? undefined });
      sum.saved = out.saved ? `Opgeslagen (${out.status})` : `Niet opgeslagen: ${out.reason}`;
    } catch (e) {
      // Onverwachte uitzondering: nooit stil. Zichtbaar op het eindscherm en als melding.
      sum.saved = `Niet opgeslagen: onverwachte fout (${e instanceof Error ? e.message : String(e)})`;
      overlays.toast('De rit kon niet worden opgeslagen.', 6000);
    }
  }

  /** Bewaart de actuele HUD-status als concept (zodat niets verloren gaat bij het afsluiten van de app). */
  async function saveCurrentDraft(state: 'gepauzeerd' | 'lopend'): Promise<void> {
    if (!opts.db || !activeProfile || !activeGame) return;
    const hud: HudModel | null = session.hud();
    if (!hud) return;
    const get = (k: string) => hud.fields.find((f) => f.key === k)?.value ?? null;
    const draft: RideDraft = {
      sessionId: rideId,
      gameId: activeGame.meta.id,
      title: activeGame.meta.title,
      profileId: activeProfile.id,
      startedAt: rideStartedAt,
      elapsedS: parseClock(String(get('time') ?? '0')),
      distanceKm: Number(get('distance') ?? 0) || 0,
      hud: hud.fields.map((f) => (f.unit !== undefined ? { key: f.key, value: f.value, unit: f.unit } : { key: f.key, value: f.value })),
      reason: state === 'gepauzeerd' ? (pauseReason ?? 'gebruiker') : 'lopend',
      savedAt: clock.now(),
    };
    lastDraftT = clock.now();
    await saveDraft(opts.db, draft);
  }

  async function clearCurrentDraft(): Promise<void> {
    // finishRide/abortRide kunnen een opslagcallback plannen die pas na shutdown wordt uitgevoerd.
    // De database-eigenaar (main of test) mag de verbinding na shutdown sluiten.
    if (shuttingDown || !opts.db) return;
    try {
      await clearDraft(opts.db);
    } catch (error) {
      // Bij afsluiten kan IndexedDB al gesloten zijn. Dit is geen gebruikersfout en mag geen
      // onbehandelde promise veroorzaken; tijdens een actieve app blijft de fout zichtbaar in het log.
      if (!shuttingDown) log('warn', `Concept-rit kon niet worden gewist: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /** Toont of verbergt het pauzepaneel en werkt de knoptekst bij. */
  function renderPause(): void {
    const paused = session.state === 'paused';
    if (pauseEl) {
      pauseEl.hidden = !paused;
      // Do not replace the button every 100 ms: pointerdown and click must target
      // the same DOM node (also for slower touch presses and keyboard focus).
      const reason = paused ? (pauseReason ?? 'gebruiker') : '';
      if (pauseEl.dataset.reason !== reason) {
        pauseEl.dataset.reason = reason;
        pauseEl.replaceChildren();
        if (reason) {
          pauseEl.append(el('p', 'pause-text', PAUSE_TEXT[reason]));
          const resume = el('button', 'p pause-resume', '▶ Hervat');
          resume.type = 'button';
          resume.addEventListener('click', () => void resumeRide());
          pauseEl.append(resume);
        }
      }
    }
    const exit = document.querySelector('.screen.game .stop');
    if(exit&&session.isActive&&exit.textContent!=='Stop')exit.textContent='Stop';
    const pb = document.querySelector('.screen.game .pause-toggle');
    if (pb) pb.textContent = paused ? '▶ Hervat' : '⏸ Pauze';
  }

  // Tab/app verborgen (scherm uit, andere app, telefoon). Spelgebonden beleid; overige spellen: ongewijzigd.
  const onHidden = () => {
    if (document.visibilityState !== 'hidden') return;
    const beleid = beleidVoor(activeGame?.meta.id);
    if (beleid && session.isActive) {
      // Vóór de start (preparing/countdown) valt er niets te pauzeren: dan altijd afbreken.
      if (beleid.achtergrond === 'afbreken' || session.state === 'preparing' || session.state === 'countdown') {
        abortRide('user');
        return;
      }
      if (session.state === 'running') pauseRide('achtergrond');
      device.abandonAll();    // trainer veilig vrijgeven; de verbinding blijft bestaan
      return;
    }
    if (session.state === 'running') pauseRide('achtergrond');
    if (session.isActive) device.abandonAll();    // weerstand naar nul; de verbinding blijft bestaan
  };
  document.addEventListener('visibilitychange', onHidden);

  // A5: all active solo sessions end on loss, without awarding an unfinished result.
  const offLoss = device.onDisconnect(() => {
    if(session.isActive)abortRide('disconnect');
  });

  function renderStartCountdown(): void {
    if (!countdownEl) return;
    const remaining = countdownAt - clock.now();
    if (session.state !== 'countdown' && (session.state !== 'running' || remaining <= -800)) {
      countdownEl.remove(); countdownEl = null; return;
    }
    const steps = ['GTBVI', 'TBV', 'BIV', 'III', 'II', 'I', 'START!'];
    const text = steps[Math.max(0, Math.min(6, 6 - Math.ceil(remaining / 1000)))]!;
    if (countdownEl.textContent === text) return;
    countdownEl.replaceChildren(...Array.from(text, (c) => el('span', text === 'START!' ? 'cstart' : 'GTB'.includes(c) ? 'cgtb' : 'civ', c)));
  }

  let closingGame = false;
  const gameCues = new GameCues();
  let lastVluchtEffect = 0;
  let escapeCelebrated = false;
  let bustedShown = false, bustedAt = 0, bustedCadence = 0, bustedSpeed = 0;
  let sireneMuted = false;
  let powerReadySince: number | null = null;
  function loopTick(): void {
    if (shuttingDown) return;
    // Simulator: meting elke 0,5 s verversen, anders wordt die na 2 s als verouderd beschouwd
    if (opts.adapter.kind === 'simulator' && clock.now() - simLastEmit >= 500) emitSim();

    if (session.state === 'countdown' || session.state === 'running' || session.state === 'paused') session.tick();
    const frozenChase = bustedShown || (activeGame?.meta.id === 'vluchten' && hudNumber('_bustedReady') === 1)
      || (['speed','achtervolging'].includes(activeGame?.meta.id ?? '') && hudNumber('_busted') === 1)
      || (activeGame?.meta.id === 'ftp-test' && session.hud()?.fields.find(f => f.key === 'phase')?.value === 'busted');
    if(frozenChase&&!bustedShown&&session.state==='running'){
      bustedShown=true;bustedAt=clock.now();bustedCadence=hudNumber('cadence');bustedSpeed=hudNumber(activeGame?.meta.id==='ftp-test'?'_visualSpeed':'speed');
      audio.playBusted();
    }
    if (bustedResultButton) bustedResultButton.hidden = !(bustedShown && session.state === 'running' && clock.now()-bustedAt >= BUSTED_CUE_S*1000);
    const coastRate=frozenChase?bustedFrame((clock.now()-bustedAt)/1000).rate:1;
    const moving = session.state === 'running' && coastRate>0;
    const escaping = activeGame?.meta.id === 'vluchten' && hudNumber('_escaped') === 1;
    setPlayerCadence(moving && !escaping ? (frozenChase?bustedCadence*coastRate:hudNumber('cadence')) : 0, session.state === 'running' || session.state === 'paused', moving,coastRate);
    setVehicleSpeed(moving ? (escaping ? 36 : frozenChase?bustedSpeed*coastRate:hudNumber(activeGame?.meta.id === 'ftp-test' ? '_visualSpeed' : 'speed')) : 0, session.state === 'running' || session.state === 'paused',coastRate);
    renderStartCountdown();
    if (session.state === 'running' || session.state === 'paused' || (session.state === 'countdown' && activeGame?.meta.id === 'vluchten')) {
      const ctx = gameCanvas?.getContext?.('2d') ?? null;
      renderFrame(ctx, context => {
        if (ctx && activeGame?.meta.id === 'training-creator' && trainingScene) {
          trainingScene(ctx, hudNumber('cadence'), moving, clock.now(), String(session.hud()?.fields.find(f=>f.key==='_coach')?.value ?? 'maya'), hudNumber('_coachCadence'));
          // Training profile is drawn separately below the scene.
        } else session.render(context);
      }, activeGame?.meta.id === 'vluchten' ? CHASE_VIEW : {width:360,height:activeGame?.meta.id === 'training-creator' ? 202.5 : 240}, activeGame?.meta.id, riderId(activeProfile?.rider));
    }
    // Scherm aanhouden tijdens een rit (fallback: zonder Wake Lock gaat de rit gewoon door)
    if (session.state === 'running' && !wake.held && clock.now() - lastWakeTryT >= 5000) {
      lastWakeTryT = clock.now();
      void wake.acquire();
    }
    // Periodiek bewaren van de actuele status tijdens een rit (elke 5 s)
    if (session.state === 'running' && clock.now() - lastDraftT >= 5000) void saveCurrentDraft('lopend');

    // Audio: intensiteit uit de rit (v1: MI). Alleen Free Ride heeft deze mapping; andere spellen krijgen een vaste waarde.
    if (session.state === 'running' || session.state === 'paused') {
      if (activeGame?.meta.id === 'vluchten' && session.state === 'running') {
        const fields = session.hud()?.fields ?? [];
        const serial = Number(fields.find(f=>f.key==='_effectSerial')?.value ?? 0);
        if (hudNumber('_escaped') === 1 && !escapeCelebrated) {
          escapeCelebrated = true;
          audio.playVluchtEffect('escaped');
          celebrate('ESCAPED!', 'big');
        }
        if (serial > lastVluchtEffect && !hudNumber('_escaped')) {
          lastVluchtEffect = serial;
          const effect = String(fields.find(f=>f.key==='_effectName')?.value);
          if (!bustedShown && (effect !== 'sirene' || !sireneMuted)) audio.playVluchtEffect(effect);
        }
      }
      if (session.state === 'running' && (activeGame?.meta.id === 'sprint8' || activeGame?.meta.id === 'ftp-test')) {
        const fields = session.hud()?.fields ?? [];
        const value = (key: string) => fields.find(f => f.key === key)?.value;
        const sprint = activeGame.meta.id === 'sprint8';
        const result = sprint ? JSON.parse(String(value('_uitslag') ?? 'null')) : null;
        for (const cue of gameCues.update(activeGame.meta.id, String(value(sprint ? '_fase' : 'phase') ?? ''), Number(value('_prepT') ?? 0), result ?? undefined)) if(cue!=='busted'&&!(bustedShown&&cue==='recover'))audio.playGameCue(cue);
      }
      const vlucht = activeGame?.meta.id === 'vluchten' || activeGame?.meta.id === 'ftp-test';
      audio.frame({ intensity: audioIntensity(), ambient: !vlucht && !bustedShown, police: vlucht || bustedShown ? 0 : hudNumber('_polNear'), chase: vlucht && !bustedShown && session.state === 'running' && !sireneMuted && !hudNumber('_bustedReady') && hudNumber('_polNear') > 0 ? Math.exp(-hudNumber('_gapExact') / 160) : 0, chaseStars: hudNumber('_stars'), chaseTime: hudNumber('_chaseElapsed'), now: clock.now() / 1000 });
    }
    // Beleid-spellen: voltooiing meldt het spel via het interne kanaal _done (zoals de routemodule).
    if (beleidVoor(activeGame?.meta.id) && session.state === 'running') {
      const fb = session.hud()?.fields ?? [];
      if (fb.some(x=>(x.key==='_trainingError'||x.key==='_fout')&&x.value===1)) finishRide('error',false);
      else if (!bustedShown && fb.find((x) => x.key === '_done')?.value === 1) finishRide('finished', true);
    }
    if (activeView && (session.state === 'running' || session.state === 'paused')) {
      const f = session.hud()?.fields ?? [];
      activeView.update(f);
      // Route uitgereden: rit netjes beëindigen (zelfde route als "stop", afgemaakt)
      if (session.state === 'running' && !bustedShown && f.find((x) => x.key === '_done')?.value === 1) finishRide('finished', true);
    }
    renderHud();
    renderPause();

    closeFinishedGame();
  }

  /** Close immediately on Stop, completion or disconnection. */
  function closeFinishedGame(): void {
    if (session.state !== 'closed' || !router.currentId?.startsWith('game:') || closingGame) return;
    if (!pendingSummary && activeGame) {
      // GameSession may already have closed itself on an exception.
      const result=addRideMetrics(withoutFinalAwards(session.result??{gameId:activeGame.meta.id,startedAt:rideStartedAt,durationS:0,metrics:[],partial:true}));
      pendingSummary={title:activeGame.meta.title,result,completed:false,reason:'error',...(replayRide?{replay:replayRide}:{})};
      pendingSave=persist(pendingSummary).then(()=>clearCurrentDraft());
    }
    void wake.release();
    closingGame=true;
    void router.pop().then(left=>left?showPendingSummary():undefined).finally(()=>{closingGame=false;});
  }

  async function showPendingSummary():Promise<void>{
    const sum=pendingSummary;pendingSummary=null;
    if(!sum||shuttingDown)return;
    await pendingSave;
    if(!shuttingDown)router.push(summaryScreen({...sum,saved:sum.saved??''}),undefined);
  }

  /** Viering van een voltooide FTP-test (v1 celebrate('finish'): confetti-uitbarstingen met een banner). */
  /** Viering (v1 celebrate): small = gewonnen sprint, finish = FTP-test, big = Sprint 8 voltooid. */
  function clearCelebrations(): void {
    for (const [layer, timer] of celebrations) {
      clearTimeout(timer);
      layer.remove();
    }
    celebrations.clear();
  }

  function celebrate(txt: string, niveau: 'small' | 'finish' | 'big' = 'finish'): void {
    if (shuttingDown) return;
    const cfg = { small: { bursts: 2, per: 16, dur: 1.8 }, finish: { bursts: 4, per: 28, dur: 3.4 }, big: { bursts: 7, per: 36, dur: 5 } }[niveau];
    const geldviering = txt === 'SPRINT GEWONNEN!' || txt === 'SPRINT 8 VOLTOOID!';
    const emoji: string[] = geldviering ? ['$', '💵'] : ['🎉','🎊','🥳','✨','🎆','⭐','🔥','💥','🏆','😄','🙌'];
    const laag = el('div', geldviering ? 'celebrate s8-geldviering' : 'celebrate');
    laag.append(el('div', 'celebrate-banner', txt));
    for (let b = 0; b < cfg.bursts; b++) {
      for (let i = 0; i < cfg.per; i++) {
        const d = el('span', 'celebrate-deeltje', emoji[Math.floor(Math.random() * emoji.length)] ?? '🎉');
        d.style.left = `${15 + 70 * Math.random()}%`;
        d.style.top = `${12 + 45 * Math.random()}%`;
        d.style.setProperty('--dx', `${(Math.random() - 0.5) * 260}px`);
        d.style.setProperty('--dy', `${-120 - Math.random() * 200}px`);
        d.style.animationDelay = `${b * (cfg.dur / cfg.bursts) * 0.6}s`;
        laag.append(d);
      }
    }
    opts.root.append(laag);
    celebrations.set(laag, setTimeout(() => {
      laag.remove();
      celebrations.delete(laag);
    }, cfg.dur * 1000));
  }

  /** v1 MI voor Free Ride: .2 + .4*min(1, P/max(100,FTP)) + .02*max(0,helling). Bronnen: HUD en profiel. */
  function audioIntensity(): number {
    const hud = session.hud();
    // Sprint 8: v1 muziekintensiteit per fase (sprint: .85+.15·min(1,vermogen/doel); rust .25; overig .10)
    if (activeGame?.meta.id === 'sprint8' && hud) {
      const fase = String(hud.fields.find((f) => f.key === '_fase')?.value ?? 'warm') as Fase;
      const pw = Number(hud.fields.find((f) => f.key === 'power')?.value ?? 0);
      const doel = Number(hud.fields.find((f) => f.key === 'doel')?.value ?? 0);
      return s8Intensiteit(fase, pw, doel);
    }
    // FTP-test: v1 MI = .5·cf + .5·pf (zie ftpMuziekIntensiteit)
    if (activeGame?.meta.id === 'ftp-test' && hud) {
      const pw = Number(hud.fields.find((f) => f.key === 'power')?.value ?? 0);
      const cad = Number(hud.fields.find((f) => f.key === 'cadence')?.value ?? 0);
      return ftpMuziekIntensiteit(pw, cad, currentFtp());
    }
    // ROUTE RIJDEN: zelfde intensiteit als Klimmen/Eigen Route in v1 (op de gefilterde routehelling)
    if (activeView && activeGame?.meta.id === 'route-ride' && hud) {
      const g = parseFloat(String(hud.fields.find((f) => f.key === 'grade')?.value ?? '0')) || 0;
      return klimIntensiteit(g);
    }
    if (activeGame?.meta.id === 'vluchten' && hud) {
      const intensity = Number(hud.fields.find((f) => f.key === '_intensity')?.value ?? 0.3);
      return Math.max(0, Math.min(1, intensity));
    }
    if (!hud || activeGame?.meta.id !== 'free-ride') return 0.3;
    const p = Number(hud.fields.find((f) => f.key === 'power')?.value ?? 0) || 0;
    const grade = parseFloat(String(hud.fields.find((f) => f.key === 'grade')?.value ?? '0')) || 0;
    const ftp = currentFtp();
    return Math.min(1, 0.2 + 0.4 * Math.min(1, p / Math.max(100, ftp)) + 0.02 * Math.max(0, grade));
  }

  /** Een numeriek veld uit de HUD (0 als het ontbreekt). Gebruikt voor interne kanalen zoals "_polNear". */
  function hudNumber(key: string): number {
    const v = session.hud()?.fields.find((f) => f.key === key)?.value;
    const n = typeof v === 'number' ? v : Number(v);
    return Number.isFinite(n) ? n : 0;
  }

  function renderHud(): void {
    if (!hudEl) return;
    const hud: HudModel | null = session.hud();
    hudEl.textContent = '';
    if (!hud) return;
    if (activeGame?.meta.id === 'vluchten') {
      const val = (key: string) => hud.fields.find(f=>f.key===key)?.value;
      const screen = hudEl.closest('.screen');
      const chat = screen?.querySelector('.vlucht-chat');
      if (chat) showRecentDialogue(chat, vluchtDialogue(String(val('_bericht') ?? '')));
      const busted = val('_bustedReady') === 1;
      const power = screen?.querySelector<HTMLElement>('.vlucht-power-overlay');
      const ready = !busted && val('_powerReady') === 1;
      const elapsed = Number(val('_chaseElapsed') ?? 0);
      if (!ready) powerReadySince = null;
      else if (powerReadySince === null) powerReadySince = elapsed;
      if (power) power.hidden = !ready || session.state === 'paused' || elapsed - (powerReadySince ?? elapsed) >= 10;
      screen?.classList.toggle('vluchten-busted', busted);
      audio.setPaused(session.state === 'paused');
      for (const b of screen?.querySelectorAll<HTMLButtonElement>('.controls button') ?? []) {
        if (b.dataset.action === 'adrenaline' || b.dataset.action === 'rookbom') b.disabled = val('_powerReady') !== 1;
        if (b.dataset.action === 'gear-1') b.disabled = val('_escaped') === 1 || Number(val('_gear')) <= 1;
        if (b.dataset.action === 'gear+1') b.disabled = val('_escaped') === 1 || Number(val('_gear')) >= 24;
      }
      const gearRow = screen?.querySelector<HTMLElement>('.vlucht-gear');
      if (gearRow) {
        gearRow.hidden = val('_gear') === 'ERG';
        const box = gearRow.querySelector('.rv-gbox');
        if (box) box.textContent = `G ${val('_gear') ?? 12}`;
      }
    }
    const priority = activeGame?.meta.id === 'speed' ? ['speed','minimum','waarschuwing'] : activeGame?.meta.id === 'achtervolging' ? ['gap','doelzone','waarschuwing'] : activeGame?.meta.id === 'training-creator' ? ['power','target','segment','resterend'] : [];
    const order = [...new Set([...priority,'time','speed','power','cadence','heartRate','distance','gear','grade','pctFtp'])];
    const rank = (key:string) => order.includes(key) ? order.indexOf(key) : order.length;
    const fields = priority.length ? [...hud.fields].sort((a,b)=>rank(a.key)-rank(b.key)) : hud.fields;
    const communication = hudEl.closest('.screen')?.querySelector('.gtb-communication');
    if (communication) { const message = String(fields.find(f => f.key === '_dialogue' || f.key === 'coach')?.value ?? ''); showRecentDialogue(communication, message); }
    const profile = hudEl.closest('.screen')?.querySelector<HTMLElement>('.gtb-training-profile');
    const segments = hudEl.closest('.screen')?.querySelector<HTMLElement>('.gtb-training-segments');
    if(profile && segments){
      const val=(key:string)=>fields.find(f=>f.key===key)?.value;
      const raw=String(val('_profile')??'');
      if(profile.dataset.source!==raw){profile.dataset.source=raw;profile.replaceChildren();const blocks=el('div','gtb-training-blocks');try{for(const seg of JSON.parse(raw) as {seconds:number;mode:string;target:number}[]){const b=el('div',seg.mode==='erg'?'erg':'sim');b.style.flexGrow=String(seg.seconds);b.style.height=`${seg.mode==='erg'?Math.max(4,seg.target/150*100):Math.max(4,(seg.target+10)/25*100)}%`;b.title=`${seg.mode.toUpperCase()} ${seg.target}% · ${seg.seconds}s`;blocks.append(b);}}catch{} profile.append(blocks,el('div','gtb-profile-marker'));}
      const marker=profile.querySelector<HTMLElement>('.gtb-profile-marker');if(marker)marker.style.left=`${Math.max(0,Math.min(100,Number(val('_progress')??0)*100))}%`;
      segments.replaceChildren();for(const [label,value] of [['NU',`${val('target')??'—'} · ${val('resterend')??0} s`],['STRAKS',String(val('hierna')??'—')],['DAARNA',String(val('daarna')??'—')]]){const card=el('div','rv-seg');card.append(el('span','rv-seg-lbl',label),el('b',undefined,value));segments.append(card);}
    }
    for (const f of fields) {
      if(profile && ['hierna','daarna'].includes(f.key)) continue;
      if (f.key === 'coach' && communication) continue;
      // Velden met een "_" zijn een intern kanaal: nooit zichtbaar
      if (activeGame?.meta.id === 'vluchten' && f.key === 'stars' && hud.fields.some(x => x.key === '_escaped' && x.value === 1)) continue;
      if (f.key.startsWith('_') && !(activeGame?.meta.id === 'vluchten' && f.key === '_energy')) continue;
      const tile = el('div', 'tile');
      tile.dataset.metric = f.key;
      if (priority.includes(f.key)) tile.classList.add('gtb-primary-metric');
      tile.append(el('span', 'lbl', f.key === '_energy' ? 'ENERGIE' : f.key === 'gap' && activeGame?.meta.id === 'achtervolging' ? 'AFSTAND VERDACHTE' : f.key === 'target' ? 'DOEL' : LABELS[f.key] ?? f.key.toUpperCase()));
      tile.append(el('b', undefined, `${typeof f.value === 'number' ? (Number.isFinite(f.value) ? new Intl.NumberFormat('nl-NL',{maximumFractionDigits:f.key==='speed'||f.key==='grade'?1:f.key==='distance'?2:0,useGrouping:false}).format(f.value) : '—') : f.value ?? '—'}${f.unit ? ' ' + f.unit : ''}`));
      if (activeGame?.meta.id === 'vluchten' && f.key === 'gap') {
        const trend = Number(hud.fields.find(x => x.key === '_gapTrend')?.value ?? 0);
        tile.classList.add(trend > 0 ? 'gap-growing' : trend < 0 ? 'gap-shrinking' : 'gap-steady');
      }
      hudEl.appendChild(tile);
    }
  }


  let timer: ReturnType<typeof setInterval> | null = null;
  if (opts.loopMs !== null) timer = setInterval(loopTick, opts.loopMs ?? 100);

  const stopVehicleAnimation = opts.loopMs !== null ? spriteLoop(() => {
    if (shuttingDown || !['vluchten','speed','achtervolging'].includes(activeGame?.meta.id??'') || session.state !== 'running' || !gameCanvas || (activeGame?.meta.id!=='vluchten'&&!bustedShown)) return;
    const ctx = gameCanvas.getContext('2d');
    if (!ctx) return;
    renderFrame(ctx, context => session.render(context), activeGame?.meta.id==='vluchten'?CHASE_VIEW:{width:360,height:240}, activeGame?.meta.id, riderId(activeProfile?.rider));
  }) : () => {};

  // Start: profiel en concept-rit laden, dan het startscherm
  void (async () => { await refreshProfile(); await router.setRoot(homeScreen, undefined); const q = new URLSearchParams(location.search); const room = q.get('room'); const game = q.get('game'); if (room && game) openLobby(game, room); })();

  return {
    router, overlays, device,
    get session() { return session; },
    loopTick,
    shutdown() {
      window.removeEventListener('beforeinstallprompt', onInstallPrompt);
      if (shuttingDown) return;
      shuttingDown = true;
      menuLifetime.abort();
      pendingSummary = null;
      vaultPower.dispose();vaultCadence.dispose();vaultCombination.dispose();
      clearCelebrations();
      countdownEl?.remove(); countdownEl = null;
      if (timer !== null) clearInterval(timer);
      stopVehicleAnimation();
      document.removeEventListener('visibilitychange', onHidden);
      offLoss();
      overlays.closeAll();
      void wake.release();
      audio.dispose();
      activeView?.dispose();
      session.finish('user');
      device.dispose();
    },
  } as App;
}
