# MP-04d3a - Nulmeting RPC en Realtime (Sprint 8)

## Uitgangspunt en afbakening
- GTBVI `main`, `package.json` toont 2.0.1. Gebruiker meldt dat GitHub Actions na MP-04d2 groen is. De eerdere simulatorproef met verbinden, rijden en stoppen was positief. Nieuwe meetwaarden van Realtime-ontvangst en RPC zijn nog niet aangeleverd.
- GitHub is via de webweergave bereikbaar. `presentation-telemetry.ts`, MP-04d2 documentatie en de regressietests zijn aanwezig; de geraadpleegde raw/UI-bestanden tonen echter nog oude verkeerscode en de oude lobby-aansluiting. De actuele commit-SHA en volledige checkout zijn niet vastgesteld. De lokale uitvoeromgeving kan GitHub niet rechtstreeks bereiken (DNS). Daarom wordt de bestaande `online.ts` alleen lokaal en op gecontroleerde ankers aangepast; het script controleert eerst de essentiële MP-04d2-aansluitingen in de lokale bron.
- MP-04d3 wordt opgesplitst in een meetpatch (a) en een eventuele optimalisatiepatch (b). **Er wordt nog geen RPC-frequentie verlaagd.** Dit volgt de overdrachtsafspraak om bij onvoldoende praktische Realtime-data de bestaande intervallen te behouden. CI zegt niet of de Realtime-ontvangst op beide apparaten betrouwbaar is.

## Gegevensstroom en waarom geen intervalwijziging
De bekeken code bevat een Sprint 8-gameplay-RPC die zowel een eigen meting opslaat als de serverklok en officiële spelersgegevens (inclusief afstanden) teruggeeft. De UI plant de volgende call 500 ms na afronding van de huidige call. MP-04d maakt een databasebroadcast uit de sample-update, maximaal eenmaal per serverseconde per speler. MP-04d2 kiest uitsluitend voor presentatie een strikt nieuwere, verse Realtime-meting. De veiligheidsmodule bevestigt eigen en peer-metingen uit de RPC; grenzen 3000/5000 ms, controle 100 ms. De statuswatcher leest periodiek (8000 ms) en bij status-hints; deze controle is onafhankelijk van gameplaytelemetrie. Het authenticatietransport herhaalt geen gameplay-RPC automatisch.

Een verdubbeling van de wachttijd zou niet alleen minder uitlezingen, maar ook minder eigen sample-updates, mogelijk andere afstandsberekeningen, minder veiligheidsmarge en andere Realtime-actualiteit opleveren. De precieze geïnstalleerde gameplay-SQL en een integrale praktijktest zijn voor die wijziging nog nodig. Het verwijderen van een statuscontrole is ook geen veilige vervanging. Geen van deze mechanismen wordt in deze patch gewijzigd. De nominale gameplay-RPC-belasting bij verwaarloosbare requestduur blijft maximaal ongeveer 240 per minuut voor twee spelers, exclusief status- en lobby-RPC's. In werkelijkheid is het aantal lager door requestduur en scheduling. Geen gemeten besparing of bandbreedtecijfer.

## Implementatie
Een passieve, opt-in `SprintNetworkProbe` per online Sprint 8-lobby-instantie begint bij de bestaande `watchMatch` en stopt samen met die watcher. Dezelfde bestaande `fetchRpc` wordt doorgegeven aan de gameplay-adapter en de lobby-backend. Er is geen extra fetch, socket, timer, opslag, retry, serverroute, SQL of gameplaycallback. Andere spellen krijgen geen probe. Als diagnostiek uit staat, geeft de wrapper dezelfde fetch-promise terug zonder meting. Bij ingeschakelde diagnostiek wordt een originele fetch-aanroep precies eenmaal uitgevoerd; het response-object en fouten worden ongewijzigd doorgegeven. De meetmodule heeft geen toegang tot trainerlease, score of wedstrijduitkomst. Een oude, nog lopende request kan geen nieuwe meetsessie beïnvloeden.

Metingen in het consolebericht `[GTBVI MP-04d3a] progress` (bij activiteit, ongeveer elke 30 seconden) en `summary` (bij stop):

| Veld | Betekenis |
|---|---|
| `watchMs` | Verstreken lokale tijd sinds de matchwatcher start, inclusief eventuele countdown; geen officiële wedstrijduur. |
| `sprint.started` / `lobbyRead.started` | Aantal daadwerkelijk aangeroepen fetchRpc-requests naar de bestaande Sprint-RPC respectievelijk lobby-read-RPC. Lobby-mutaties, auth, CORS-preflight, overige endpoints en controles vóór start van watcher niet meegeteld. Geen server-telling. |
| `completed`, `pending` | Afgeronde fetches (ook fouten) en nog lopende fetches. Een fetch die pas na het eindrapport afloopt, blijft in dat rapport pending. |
| `httpErrors`, `transportErrors` | HTTP niet-OK, respectievelijk geweigerde fetch (bijv. timeout of offline). Geen telling van server-JSON- of latere veiligheidsvalidatiefouten. |
| `meanMs`, `maxMs`, `slow1000`, `slow2000` | Tijd van fetch-aanroep tot ontvangst responseheaders of transportfout; aantallen >=1000 ms en >=2000 ms. Geen volledige sample-to-render-latency, exclusief auth vooraf, JSON-parse en safety-verwerking. |
| `perMinute` | Aantal gestarte requests / verstreken watchertijd x 60. Bij een korte test inclusief countdown kan de rate afwijken van de actieve wedstrijd. |
| `telemetry.accepted`, `peersSeen` | Aantal geaccepteerde callbacks uit het bestaande private kanaal, en aantal verschillende afzenders (in Sprint 8 normaal één). |
| `firstAfterWatchMs`, `lastSilenceMs` | Tijd tot eerste geaccepteerde callback en tijd sinds laatste geaccepteerde callback (bij geen bericht: volledige watchertijd). Countdown en beëindiging kunnen deze waarden verhogen. |
| `maxServerGapMs` | Grootste verschil tussen twee opeenvolgende geaccepteerde server-sampletijden van dezelfde peer. |
| `maxArrivalGapMs` | Grootste lokale tijd tussen twee geaccepteerde callbacks van dezelfde peer. Niet hetzelfde als netwerkvertraging; bij 0 of 1 sample is de gap 0 en niet informatief. |

Er worden alleen aggregaten gelogd, geen spelersnamen, kamercodes, tokens, URL's, ruwe meetwaarden of speler-ID's. De peer-ID's worden intern alleen voor het scheiden van de gap-statistiek gebruikt; bij stop wordt de map leeggemaakt. Het bestaande MP-04d consolebericht blijft ongewijzigd en bevat ook `rejected` (inclusief duplicates en andere geweigerde samples). Er is geen permanente opslag of automatische verzending van meetrapporten.

## Installatie
1. Zorg dat je lokale `main` MP-04d2 bevat en geen ongewenste lokale wijzigingen verloren gaan. Pak ZIP uit over de GTBVI-hoofdmap.
2. Voer in die hoofdmap uit:

   ```sh
   node scripts/apply-mp04d3a.mjs --check
   node scripts/apply-mp04d3a.mjs
   ```

   De eerste installatie verwacht één bestaand bestand gereed voor wijziging. Het script wijzigt uitsluitend `src/services/multiplayer/online.ts`, behoudt bestaande code en CRLF waar gebruikt, en controleert alle ankers voor schrijven. Bij afwijking niet forceren. Alleen de in de fout genoemde actuele bestanden hoeven dan aangeleverd te worden. De nieuwe ZIP-bestanden staan dan wel lokaal. Bij herhaling controleert het script de volledige eigen set vervangingen en meldt 0 wijzigingen. Het script verifieert geen volledige commit-identiteit; bekijk de Git-diff.
3. Commit en push via GitHub Desktop; laat de bestaande CI en productiebuild draaien. Publiceer zoals gebruikelijk. Geen SQL uitvoeren, versie 2.0.1 blijft ongewijzigd.

Voorgestelde commit: `MP-04d3a: measure Sprint 8 RPC traffic and realtime delivery without changing scheduling`

Nieuwe bestanden: `src/services/multiplayer/sprint-network-probe.ts`, `tests/multiplayer/mp04d3a-network.test.ts`, `scripts/apply-mp04d3a.mjs`, dit document. Geen andere wijzigingen, geen GitHub- of databasewrites vanuit ChatGPT.

## Korte simulatorproef
1. Open op beide simulatoren de ontwikkelaarsconsole (F12). Vóór wedstrijdstart, bij voorkeur vóór het openen van de lobby, voer uit:

   ```js
   sessionStorage.setItem('gtbvi.mp04d.debug','1')
   ```

2. Start een Sprint 8-wedstrijd met beide spelers. Rijd minimaal 4 minuten na de start (eerste sprint inclusief warming-up en herstel), varieer vermogen/cadans bij beide spelers. Noteer of de wedstrijd, tegenstanderweergave en afstanden normaal werken; idealiter later ook een volledige wedstrijd. Sluit de wedstrijd via TERUG. De eindrapporten worden gemaakt wanneer de watcher stopt (normaal bij beëindiging/verlaten of safety-stop).
3. Kopieer van **beide** consoles de laatste `[GTBVI MP-04d3a] summary`-JSON en `[GTBVI MP-04d] summary` (met rejected). Als er geen eindrapport is, noteer dat en geef de laatste progressregel door. Geen screenshots van auth/tokens of andere netwerkinformatie nodig.
4. Na test in beide vensters:

   ```js
   sessionStorage.removeItem('gtbvi.mp04d.debug')
   ```

   Deze instelling wordt bij aanvang van de watcher ingelezen; stop de wedstrijd voordat je haar verwijdert. Bij normaal spelen hoeft deze instelling niet aan te staan.

## Beslispunt MP-04d3b
- Vergelijk beide rates en fouttellingen; Realtime moet op beide spelers aantoonbaar geaccepteerde gegevens leveren. Controleer gaps inclusief uitval, niet alleen gemiddelde of CI. Gaps regelmatig boven de 2 s van de presentatiefallback, afwezigheid van data of lange RPC-duren vragen nader onderzoek; het is geen vrijgavecriterium voor het vertragen van de veiligheidsbron.
- Inspecteer de daadwerkelijke Sprint-gameplay-RPC, de integratie/cap van serverafstanden, en stel vast welke writes/reads veilig te scheiden zijn. Behoud de officiële klok, resultaten, bevestiging van eigen samples, statuscontrole en de bestaande veiligheidsdeadlines. Test ook het exacte gedrag rond sprintgrenzen en verloren verbinding, gemengde clientversies en uitval van Realtime voordat een intervalreductie wordt geactiveerd. Geen clientbroadcast als officiële score of trainerbesturing behandelen.
- Werk toe naar een meetbare nettoverbetering in RPC's, databasehandelingen en/of gegevensvolume; niet simpelweg verplaatsen naar meer WebSocket-berichten.
- MP-04e (servergestuurd pauzeren/hervatten), AZ-fietsterprofielsynchronisatie en integrale hardwaretests blijven open. Sprint 8-verkeerscorrectie MP-04d2 blijft intact.

## Testverantwoording
Daadwerkelijk in een geïsoleerde omgeving uitgevoerd:
- 8 Node-assert-scenario's tegen de echte gecompileerde TypeScript-helper: uitgeschakeld, requestclassificatie, HTTP/transportfout en timing, per-peer-gaps/privacy, geen telemetry, reportfrequentie, late completion/isolatie, falende logger. Alle akkoord. Dit zijn afzonderlijke scenario's, niet de Vitest-run.
- 6 gesimuleerde installatiescenario's op nagebouwde bronfragmenten uit de gecontroleerde webweergave en de voorgaande patch: dry-run, toepassing/CRLF, herhaling, ontbrekend anker, gedeeltelijke toepassing, ontbrekende MP-04d2-integratie. Alle akkoord; niet getest op volledige broncheckout.
- Strikte TypeScript-controle nieuwe helper met lokale tsc 5.8.3 en Node 22.16.0; akkoord. `node --check` installatiescript akkoord.
- 9 Vitest-tests toegevoegd (8 functionele en 1 statische integratie/regressie). Nog niet uitgevoerd in Vitest (geen volledige checkout of Vitest-dependencies beschikbaar). Integrale TypeScript-controle, CI, productiebuild, live Supabase, browsertests en fysieke smarttrainers voor deze patch niet uitgevoerd. De gebruiker meldt groene CI voor de voorgaande patch, niet voor deze patch.
