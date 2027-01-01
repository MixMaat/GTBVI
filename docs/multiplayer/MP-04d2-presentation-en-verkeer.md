# MP-04d2 — Realtime-weergave en Sprint 8 zonder verkeer

## Uitgangspunt en status

- GTBVI `main`, versie 2.0.1 volgens de geraadpleegde `package.json`.
- MP-04d: de gebruiker meldt dat verbinden, rijden en beëindigen met twee simulators goed lijken te werken. Eerder: CI groen en SQL geïnstalleerd. Geen nieuwe CI- of SQL-controle uitgevoerd.
- Nieuwe praktijktest geeft nog geen getallen voor `accepted`, `rejected` en `maxSampleGapMs`; daarom geen vermindering van RPC-frequentie.
- GitHub-webweergave en raw-versies waren niet overal synchroon. De MP-04d-aansluitingen in `lobby-screen.ts`, `online.ts`, `lobby-realtime.ts` en `online-match-safety.ts` zijn in geraadpleegde bronweergaven gevonden. Geen actuele commit-SHA of volledige checkout beschikbaar. Directe download vanuit de testomgeving is niet mogelijk (DNS/netwerk). Daarom gecontroleerde lokale integratie in plaats van vervangende versies van bestaande bestanden.

## Sprint 8 — verkeer

De beide Sprint 8-views maakten hun eigen cosmetische verkeer aan en bepaalden op basis van de achtergrond of dat zichtbaar was. De gedeelde `roadTrafficAllowed`-functie sluit alleen vijf arena's uit. Dat verklaart de melding bij gewone achtergronden. In beide views worden aanmaak, bijwerken en tekenen van dit verkeer verwijderd, onafhankelijk van de gekozen achtergrond. De bestaande scenery-, publiek-, fietser- en lijnweergave blijven intact. Er is geen wijziging in de gedeelde verkeersmodule of in andere spellen.

Broncodecontrole van de achtergrondkeuze: alle 14 keuzes zijn mogelijk voor Sprint 8. Het onderstaande is de beoogde toestand na toepassing van de patch (geen visuele browsertest).

| Achtergrond | Voorheen door verkeersfilter toegestaan? | Na patch solo + online |
|---|---|---|
| Vice City | Ja | Geen verkeer |
| Ocean Drive | Ja | Geen verkeer |
| Suburbia | Ja | Geen verkeer |
| Eindhoven | Ja | Geen verkeer |
| Holland | Ja | Geen verkeer |
| Alkmaar | Ja | Geen verkeer |
| Italië | Ja | Geen verkeer |
| Frankrijk | Ja | Geen verkeer |
| Rotterdam | Ja | Geen verkeer |
| Philips Stadion | Nee | Geen verkeer |
| AZ Stadion | Nee | Geen verkeer |
| Colosseum | Nee | Geen verkeer |
| Wielerbaan Roubaix | Nee | Geen verkeer |
| De Kuip | Nee | Geen verkeer |

Ook de gedeelde scenery-renderer en de gespecialiseerde scenery-modules gecontroleerd op verwijzingen naar de verkeerscode; daar geen `traffic`-verwijzingen gevonden. Geen afbeeldingsbestanden gedownload of visueel geïnspecteerd. De twee nieuwe regressietests controleren op broncodeniveau dat beide Sprint 8-views geen verkeersrenderer of verkeerssimulatie meer bevatten; daardoor is de correctie niet afhankelijk van een lijst met achtergronden, ook niet bij nieuwe achtergronden of een fallback-scène.

## Multiplayer — eerste benutting van Realtime

`PresentationTelemetry` is een generieke, wedstrijdlokale cache per medespeler. De bestaande `MatchTelemetryOrder` en bestaande private wedstrijdverbinding blijven de validatie en ontvangst verzorgen. In Sprint 8 wordt na ontvangst van een officiële RPC-meetwaarde een nieuwere Realtime-meting gebruikt voor uitsluitend:

- getoond vermogen en cadans van de tegenstander;
- cadans van de grafische trapanimatie van de tegenstander.

Geen extra websocket, timer of netwerkverzoek. De Realtime-meting wordt alleen gekozen als deze strikt nieuwer is dan de RPC-meting, minder dan 2 seconden oud is op beide klokken en niet meer dan 500 ms in de toekomst ligt ten opzichte van de bestaande geschatte servertijd. Bij ontbrekende, te oude of gelijke gegevens blijft de bestaande RPC-weergave beschikbaar. Ontbrekende individuele waarden worden niet met oudere waarden vermengd. Voor countdown en na afronding blijft de bestaande presentatie leidend.

De bestaande afstand, positieverschillen, coaching, scores, prijzen, wedstrijdklok, veiligheidscontrole, status en trainerbesturing blijven gebaseerd op hun oorspronkelijke bronnen. Er wordt niets toegevoegd aan de safety-watchdog en er worden geen veiligheidstermijnen gewijzigd. Een RT-bericht wordt nooit gebruikt voor een trainercommando.

De bestaande MP-04d database-trigger wordt gevoed vanuit de bestaande Sprint-RPC en geeft maximaal één meting per speler per serverseconde door. Het verlagen van RPC-verkeer zou daarom ook de officiële afstandsberekening, veiligheidscontrole en/of actualiteit van de broadcast kunnen beïnvloeden. Niet wijzigen zolang een alternatief en metingen ontbreken. De theoretische netwerkbelasting blijft ongewijzigd ten opzichte van MP-04d; geen gemeten besparing.

## Bestanden

Nieuwe bestanden (in ZIP):

- `src/services/multiplayer/presentation-telemetry.ts`
- `tests/multiplayer/mp04d2-presentation.test.ts`
- `scripts/apply-mp04d2.mjs`
- `docs/multiplayer/MP-04d2-presentation-en-verkeer.md`

Bestaande bestanden die door het installatiescript lokaal worden aangepast:

- `src/ui/sprint8-view.ts`
- `src/ui/multiplayer-sprint.ts`
- `src/ui/lobby-screen.ts`

Geen wijzigingen aan versienummer, workflows, assets, Supabase of andere games. De patch is niet op GitHub of live Supabase toegepast. De nieuwe bronbestand/test worden met de ZIP toegevoegd; de bestaande bestanden worden uitsluitend via gecontroleerde bronankers aangepast. Alle benodigde ankers en voorwaarden worden gecontroleerd voordat de bestaande bestanden worden geschreven. Bij afwijkingen stopt de integratie; bij een schrijffout probeert het script eerdere wijzigingen terug te draaien. Herhaald toepassen is toegestaan als de drie bestanden volledig verwerkt zijn.

## Installatie

1. Zorg dat je lokale `main` de huidige MP-04d bevat en dat je geen niet-gecommitteerde wijzigingen verliest.
2. Pak de ZIP uit over de hoofdmap van GTBVI (de map met `package.json`).
3. Open daar een terminal en voer uit:

   ```sh
   node scripts/apply-mp04d2.mjs --check
   node scripts/apply-mp04d2.mjs
   ```

   Eerste installatie: de controle verwacht 3 bestaande bestanden en schrijft niets. Daarna worden die 3 bestanden aangepast. Bij een afwijking niet forceren. Geef alleen de in de fout genoemde bronbestanden door; de bestaande bestanden zijn bij een ankerafwijking niet aangepast. De nieuwe bestanden uit de ZIP staan dan wel in de repository.
4. Controleer `git diff` en de nieuwe bestanden in GitHub Desktop. Commit en push, laat Actions testen en publiceer volgens je bestaande werkwijze. Desgewenst lokaal: `npm test`, `npm run typecheck`, `npm run build`.
5. Geen SQL uitvoeren.

Voorgestelde commitomschrijving:

`MP-04d2: use fresh realtime telemetry for Sprint 8 presentation and remove road traffic`

## Teststatus

Daadwerkelijk in een geïsoleerde omgeving uitgevoerd:

- 8 scenario's met Node-asserties tegen de echte nieuwe TypeScript-cache (alle akkoord): voorkeur nieuwere metingen, fallback bij afwezigheid, gelijke/oudere metingen, verval op beide klokken, toekomst/ongeldige klokken, duplicaten, deelnemersisolatie, null-metingen.
- 6 installatiescenario's op nagebouwde bronfragmenten uit de gecontroleerde webweergaven (alle akkoord): dry run zonder schrijven, toepassing inclusief verwijderen verkeer en aansluiten callback met CRLF-behoud, herhaling, afwijkend bronanker, gedeeltelijke toepassing, ontbrekende MP-04d-voorwaarde. Dit was geen test op de volledige repository.
- `node --check` van het werkelijke installatiescript: akkoord.
- Geïsoleerde strikte TypeScript-controle van de nieuwe helper met de twee gecontroleerde bestaande typecontracten (lokale TypeScript 5.8.3, niet de repositoryversie 5.6.3): akkoord.

Toegevoegd voor de repository: 10 Vitest-tests (8 cachetests, 2 statische verkeersregressietests). Niet uitgevoerd in Vitest: de volledige checkout en Vitest-dependencies waren niet beschikbaar. Volledige testsuite, integrale TypeScript-controle, productiebuild, CI, browsertests, live Supabase en fysieke trainerpraktijktests staan open. Geen claim op groene CI of bewezen werking op fysieke trainers.

## Praktijktest na publicatie

- Herhaal met twee simulatoren: verbinden, lobby, countdown, rijden, beëindigen. Controleer bij beide spelers de tegenstanderwaarden en trapanimatie; wissel af tussen verschillende vermogens/cadansen.
- Test solo en online op minimaal een gewone straat (bijv. Vice City of Eindhoven) en een stadion (bijv. AZ Stadion of De Kuip). Idealiter loop alle 14 achtergronden langs. Tijdens warming-up, sprint, herstel, cooling-down en countdown geen rijdende auto's.
- Controleer als regressie dat de bestaande verkeersfunctionaliteit van andere spellen blijft werken.
- Optioneel: activeer vóór de start de eerdere diagnostiek `sessionStorage.setItem('gtbvi.mp04d.debug','1')`. Controleer in beide consoles of accepted stijgt en noteer rejected/maxSampleGapMs. `maxSampleGapMs` is geen netwerkvertraging.
- Tijdens het rijden toont `document.querySelector('.mp-sprint-view [data-source]')?.getAttribute('data-source')` welke bron de tegenstanderweergave op dat moment gebruikt (`realtime`, `rpc` of `none`). Een overgang tussen RPC en Realtime is normaal omdat RPC ook actuele gegevens levert. Na test `sessionStorage.removeItem('gtbvi.mp04d.debug')`.
- AZ-fietster bij de tegenstander weergegeven als standaardprofiel: gemeld, niet opgelost. Later onderzoeken in combinatie met spelersprofiel, beschikbare assets/downloads en servervalidatie. Geen aanname dat het uitsluitend een assetprobleem is.

## Vervolg

Eerst de integratie en Realtime-ontvangst bevestigen. Pas daarna evalueren hoe RPC-belasting werkelijk kan worden verminderd, zonder de bestaande racegegevens of veiligheid te verzwakken. Servergestuurd pauzeren/hervatten (MP-04e) blijft open; spelregels en trainerhervatting worden niet in MP-04d2 aangepast.
