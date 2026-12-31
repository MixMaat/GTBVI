# GTBVI — prestatie- en downloadbeheer, testpatch 1

Uitgangspunt: actuele openbare main-broncode, package.json versie 2.0.1, bestaande Vite-build en Service Worker. Geen versieverhoging, nieuwe grafische assets, wijzigingen aan Supabase, spelregels, trainerbesturing, gebruikersdatabase of workflows. Deze patch is een eerste technische implementatie; nog niet een volledig vrijgegeven productieversie.

## Installatie

Pak de ZIP uit over de hoofdmap van GTBVI. De mappenstructuur is relatief aan de repository. Commit en publiceer pas na de hieronder genoemde controles. De bestaande `npm run build` roept `scripts/stamp-sw.mjs` al aan; die stap genereert nu ook `dist/download-manifest.json`. Geen handmatige manifestgeneratie of nieuwe npm-dependencies nodig. Het actuele package.json-versienummer blijft gelijk; elke verschillende build krijgt een inhouds-ID.

## Werking

- Bij opstarten worden alleen de standaard sprite-afbeeldingen vooraf aangevraagd; andere fietsers, voertuigen en onderdelen worden pas bij weergave geladen. Voorheen werden alle sprites, pedaalsheets en voertuigonderdelen in één keer opgevraagd. De bestaande fallback-tekeningen blijven beschikbaar.
- De Service Worker gebruikt voor bekende statische bestanden cache-first, controleert SHA-256 bij nieuwe downloads en gebruikt een cache per build en basispad. De inventaris wordt uit de daadwerkelijke Vite-uitvoer gegenereerd. Lokale status wordt uit de Cache API bepaald; voorkeuren worden in localStorage bewaard. Geen nieuwe database nodig.
- Compact bevat de kern; standaard bevat aanbevolen gedeelde assets en Vice City; compleet bevat alle geïnventariseerde bestanden; zelf kiezen kan per module. Radiozenders zijn individueel optioneel. Omgevingen en kluis/trainingsassets hebben afhankelijkheden van gedeelde onderdelen. Er is een knop om niet-geselecteerde lokale modules te verwijderen. De browser kan alsnog caches verwijderen bij opslagdruk; het scherm toont dan de werkelijke toestand.
- De nieuwe downloadcentrale gebruikt Bungee, Orbitron, bestaande neonkleuren, bestaande cyclist-player en police-car sprites. Zes sterren en voortgang per gedownloade byte/bestand; 100% en de zesde ster verschijnen alleen na voltooiing. Fout en herhalen in hetzelfde scherm. De voortgang is werkelijk ontvangen bytes, niet een timer. Een gedeelde download kan alleen op bestandsniveau gerapporteerd worden. Bij een herpoging kan de voortgang tijdelijk teruglopen. Geen nieuwe artwork of audio.
- Fullscreen, update en opslagbevestiging gebruiken de bestaande Overlays-wachtrij. De fullscreenkeuze wordt permanent lokaal onthouden. Configuratie en updatemelding verschijnen uitsluitend op het hoofdmenu, niet tijdens een rit. De bestaande handmatige fullscreenknoppen in app.ts blijven ongewijzigd.
- Updates: de actieve worker en cache blijven gedurende bestaande gecontroleerde tabbladen actief; een nieuwe worker installeert een gecontroleerde basis. Ongewijzigde bestanden met dezelfde hash worden waar beschikbaar uit de oude cache hergebruikt. Een speler kan optionele modules voor de wachtende worker downloaden. Sluit vervolgens alle GTBVI-tabbladen en open opnieuw. Geen geforceerde reload of onmiddellijke workeractivatie. Legacy-caches worden alleen hergebruikt/verwijderd als hun scope herkenbaar en volledig passend is.
- Radio: online streaming zonder automatische volledige MP3-download. Bij vooraf gedownloade MP3-bestanden beantwoordt de worker enkelvoudige byte ranges uit de gecontroleerde volledige cache (HTTP 206/416). Geen 206-responses in de volledige cache. Persoonlijke of dynamische Supabase-requests worden niet gecachet.

## Bewuste afbakening en risico's

1. De huidige game-registry laadt alle GameModule-code eager. De eerste patch splitst statische spelassets (incl. kluis) en omgevingen, niet de JavaScript-spelmodules. Werkelijke lazy game imports vereisen een gerichte uitbreiding van registry en app-shell.
2. Ontbrekende assets worden automatisch opgehaald zodra de bestaande renderer ze opvraagt. Er is nog geen afzonderlijke preflight die bij elk startpunt (solo, route, training, kluis, multiplayer) alle essentiële assets valideert vóór de trainerlease en de countdown. Bij trage/offline verbinding kunnen fallback-beelden of ontbrekende optionele illustraties voorkomen. Niet beloven dat compact elk spel volledig offline ondersteunt. De volgende stap is per spel/omgeving een precieze afhankelijkhedenlijst en veilige startcontrole.
3. GitHub Pages bewaart geen gegarandeerd opvraagbare oude versies van gewijzigde publieke bestanden. De worker weigert een niet-radio-bestand met afwijkende hash. Daardoor kan een oude actieve versie een eerder ongecachet, gewijzigd/verwijderd bestand niet meer laden. Volledige garantie vergt immutable versie-URL's met serverretentie. Online radio-streaming blijft bewust niet hash-gepind.
4. De browser bepaalt het moment van activeren van de wachtende worker zodra alle oude clients weg zijn. Later stelt een melding uit binnen de actieve sessie; dit is geen onbeperkt uitstel over een volledige herstart. Basiswissel is atomair, niet alle gekozen optionele modules worden gegarandeerd geïnstalleerd als de speler de pagina voortijdig sluit. Na activatie kunnen ontbrekende opties opnieuw worden opgehaald.
5. Updatevenster geeft gewijzigde modules, basis/optioneel, omvang en actieve/nieuwe build weer. Er is nog geen door de ontwikkelaar beheerde compatibiliteitsmatrix voor werkelijk verplichte updates, geen blokkade van incompatibele spellen en geen redactionele release notes. Maak dergelijke blokkades niet automatisch op basis van een hashverschil.
6. SHA-256 van een groot bestand via Web Crypto vereist buffering; tijdelijke geheugendruk bij zeer grote radio's is mogelijk. De Cache API kan extra ruimte vergen tijdens een update door twee caches. De browserquota-inschatting is indicatief.
7. Geen volledige lokale repository of npm-installatie beschikbaar: directe GitHub-toegang uit de uitvoeromgeving mislukte (DNS); afzonderlijke actuele bronbestanden zijn via de openbare GitHub-webweergave gecontroleerd. De volledige productiebuild, Vitest-suite, Chromium-tests, offline echte spelstart, actual MP3 playback en FPS/starttijdmeting zijn niet uitgevoerd. Dit is een testpatch, geen gegarandeerd regressievrije release.

## Uitgevoerde en toegevoegde controles

- Uitgevoerd: Node 22 mock Cache API/Service Worker-tests, `node --test tests/downloads/modular-worker.test.mjs`: 3 testgroepen geslaagd. Testen manifest en hashes, compact/zelf kiezen/compleet, on-demand cache, offline basis, MP3 byte ranges, retry en gedeeltelijk resultaat, verwijdering, twee versiecaches en activatie.
- Uitgevoerd: syntaxiscontrole worker/buildscript; TypeScript-controle nieuwe manager en downloadscherm met beperkte interface-stubs (geen volledige project-typecheck).
- Toegevoegd, niet uitgevoerd: Vitest-tests `tests/downloads/manager.test.ts` (presets, afhankelijkheden, updates, zes sterren); Chromium-smoketest `tests/e2e/download-manager.mjs` (fullscreen, onboarding, offline basis, keuze onthouden).

Op eigen repository:

```sh
npm ci
npm test
npm run typecheck
npm run build
node --test tests/downloads/modular-worker.test.mjs
node tests/e2e/download-manager.mjs
npm run e2e
```

De bestaande E2E-script voor Vluchten gaat uit van het oude opstartproces; bij de nieuwe onboarding moet eerst fullscreen worden afgehandeld en de relevante offline modules geïnstalleerd. Controleer dit voordat je conclusies trekt uit een mislukte E2E. Test ook update met twee tabbladen, update tijdens een echte rit, online/offline radio (inclusief seek), opslag bijna vol, en vergelijk netwerkverkeer bij eerste en tweede start. Verifieer alle bestaande spellen en omgevingen.
