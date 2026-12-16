# GTB VI – Grand Theft Bike VI (v1.8.0)

Een bike-trainer-game voor de browser. Werkt op Android met Google Chrome, via Web Bluetooth met een echte
Wahoo KICKR CORE 2 of Zwift Ride. Zonder trainer draait de app met een simulator.

Versie 1.8.0 is de basis van de modulaire applicatie. Het vernieuwde hoofdmenu gebruikt de Wanted Ride-neonstijl. De zichtbare spelkeuze bevat Vluchten, Sprint 8, Eigen Route en FTP-test. Free Ride blijft in de code aanwezig voor compatibiliteit en tests, maar wordt niet meer in het hoofdmenu aangeboden. Vluchten is een eerste ontwikkelversie tegen een politie-AI; spelbalans en trainerervaring moeten nog op een echte KICKR worden getest.

Multiplayer tussen spelers op verschillende locaties is nog niet beschikbaar. Bij de spelkeuze wordt de toekomstige wedstrijdvorm alvast getoond als niet-beschikbare optie. Daarvoor is een aparte realtime backend en ondersteuning voor meerdere trainerverbindingen nodig; het architectuurvoorstel staat in `docs/REMOTE-MULTIPLAYER-ARCHITECTUUR.md`.

## Vereisten
- Node.js 22 (of nieuwer) en npm.
- Voor de browsertest: Google Chrome of Chromium. Stel het pad in met `CHROME_PATH` (zie hieronder).
- Voor Web Bluetooth op een telefoon: Android met Google Chrome, via HTTPS.

## Installeren en bouwen
```
npm ci                 # installeert exact de versies uit package-lock.json
npm run dev            # ontwikkelserver (http://localhost:5173/GTBVI/)
npm test               # alle unit- en integratietests
npm run typecheck      # TypeScript-controle
npm run build          # tests, typecheck en productiebuild (map dist/)
node scripts/verify-dist.mjs   # controle van de build-uitvoer
```

Lokaal via HTTPS testen met een telefoon (nodig voor Web Bluetooth):
```
HTTPS=1 npm run dev -- --host
```

Browsertest (offline-controle): eerst `npm run build`, dan
```
CHROME_PATH=/pad/naar/chrome npm run e2e
```
De screenshots komen in `e2e-screenshots/` (niet meegeleverd en niet naar GitHub).

## Basispad
De app staat op `/GTBVI/` (de GitHub Pages-URL van de repository `GTBVI`). Dat is ingesteld in
`vite.config.ts`. Een ander basispad kan met de variabele `GTB_BASE`, bijvoorbeeld `GTB_BASE=/ npm run build`
voor een lokale test op de root. `scripts/verify-dist.mjs` controleert hetzelfde basispad.

## Publiceren via GitHub Pages
De workflow `.github/workflows/pages.yml` publiceert **niet automatisch**. Hij start alleen handmatig
(Actions → "Deploy GTB VI v2 naar GitHub Pages" → Run workflow). De deploy-stap draait alleen vanaf de
branch `main`. Zie de handleiding in de oplevering voor de stappen op GitHub.

## Structuur
- `src/` – applicatie: app-shell (`app.ts`), core (sessie, registry), spellen (`games/`), trainerlaag
  (`services/device/`), routes, opslag (IndexedDB), gebruikersinterface (`ui/`).
- `public/` – manifest, service worker, iconen.
- `tests/` – unit-, integratie- en browsertests. `tests/visueel/` bevat visuele fixtures die niet in de build
  terechtkomen.
- `scripts/` – service worker-versie (`stamp-sw.mjs`) en build-controle (`verify-dist.mjs`).
- `.github/workflows/pages.yml` – GitHub Pages-workflow.

## Gegevens en privacy
Profielen, ritten en routes worden alleen lokaal in de browser opgeslagen (IndexedDB). Er wordt niets naar een
server gestuurd. Kaarten op het ritscherm laden OpenStreetMap-tegels (`tile.openstreetmap.org`).

## Hardware
De trainerbesturing (ERG en SIM) en de verbindingslogica zijn niet getest met echte hardware in de
automatische tests. De testpagina `ftms-check.html` helpt bij een handmatige controle van de trainer.

## Licentie en naamgeving
© MixMaat. Grand Theft Bike VI is een hobbyproject.
