# MP-04d3b - adaptieve Sprint 8 RPC-frequentie en baanmarkeringen

Uitgangspunt: GTBVI 2.0.1, main, MP-04d2 en MP-04d3a. Geen versie-, workflow-, asset- of databasewijzigingen. MP-04d2 houdt Sprint 8 in beide modi vrij van verkeer. Geen directe wijziging aan GitHub of live Supabase.

## Installatie

1. Pak de ZIP uit over de lokale GTBVI-repository met behoud van mappenstructuur.
2. Voer vanuit de repository uit: `node scripts/apply-mp04d3b.mjs --check`.
3. Bij een geslaagde controle van vier bestaande bronbestanden: `node scripts/apply-mp04d3b.mjs`.
4. Controleer GitHub Desktop en commit/push. Voorgestelde commit: `MP-04d3b: pace quiet Sprint RPCs and lock start/finish markers to the road`.
5. Laat GitHub Actions de volledige TypeScript-check, Vitest en productiebuild uitvoeren.

Geen SQL-installatie vereist. Het script stopt bij afwijkende bronankers of een gedeeltelijke installatie, controleert eerst alle bestanden en stageert wijzigingen met backups voordat het ze toepast. De integrale checkout kon niet in de testcontainer worden opgehaald; gecontroleerde openbare bronweergaven op GitHub waren niet overal synchroon. Daarom geen vervanging van complete bestaande bestanden. Bij een fout in --check: stuur de exacte foutmelding, wijzig de bron niet op goed geluk. Een herhaalde installatie rapporteert nul wijzigingen.

## Sprint 8 - grafische correctie, solo en multiplayer

De oude weergave berekende de lijnpositie op basis van resterende tijd, onafhankelijk van de scrollafstand. De gemeenschappelijke nieuwe module gebruikt een vaste wereldpositie per markering en dezelfde visuele travel-waarde als de weg/arena. Alle 16 grenzen (start en finish van acht sprints) gebruiken de bestaande tijden. Tijdens de korte laatste aanloop wordt de gezamenlijke visuele scrollsnelheid tijdelijk vastgelegd; zo blijft de streep vast op het wegdek en bereikt deze rond de fasegrens het voorwiel. Daarna volgt het wegdek weer de bestaande cadansafhankelijke snelheid, zonder sprong naar de oude absolute offset. Bij zeer lage cadans geldt een beperkte visuele minimumsnelheid gedurende deze aanloop. Dit is alleen beeldweergave: de timer, vermogens, modelafstand, afstandsberekening, weerstand, beloningen en score veranderen niet. Bij een grote framesprong kan een visuele grens worden overgeslagen. Werkelijke visuele aansluiting moet nog in de browser worden getest.

In Philips Stadion, AZ Stadion, De Kuip en Colosseum staat de voetlijn van het publiek op 28% van de baanhoogte. Beide strepen worden vanaf die voetlijn + 1 canvaspixel getekend; ze lopen niet meer door het publiek. Roubaix heeft 0% publieksdiepte. Alle negen straatomgevingen gebruiken de volledige vrije baan vanaf de bovenkant + 1 pixel. Het canvas wordt ook daadwerkelijk afgeknipt op de berijdbare rechthoek. De originele publiekslagen en parallaxfactoren blijven ongewijzigd.

Gecontroleerde omgevingen (broncode, niet browser): Vice City, Ocean Drive, Suburbia, Eindhoven, Holland, Alkmaar, Rotterdam, Italie, Frankrijk, Philips Stadion, AZ Stadion, De Kuip, Colosseum, Roubaix. Alle weg-/baanlagen hebben factor 1 en dezelfde signed-offsetconventie. Ook de singleplayer-fallback volgt dezelfde visuele travel-waarde. De oude geexporteerde helper sprintLijnX blijft beschikbaar voor bestaande tests/compatibiliteit maar wordt niet langer door de renderer gebruikt.

## Sprint 8 - netwerk

Nulmeting (door gebruiker): 117,789 s en 324,896 s; respectievelijk 110 en 317 geaccepteerde Realtime-berichten, 0 geweigerd. Langste meting: 104,3 Sprint-RPC/min en 8,1 lobby-RPC/min, gemiddelde Sprint-RPC RTT 57 ms, grootste aankomstinterval Realtime 1397 ms, grootste servermeetinterval 1530 ms. Een HTTP 400 aan einde, 0 transportfouten. Dit zijn afzonderlijke meetperiodes, niet een gelijktijdige som voor twee spelers.

De bestaande 500 ms wachttijd na antwoord wordt alleen in warming-up/herstel/cooling-down onder voorwaarden 800 ms. Geen vertraging tijdens de 30-seconden-sprints, vanaf minstens 5 s ervoor en tot minstens 5 s erna; ook geen vertraging in de eerste en laatste vijf seconden van de wedstrijd. De planning houdt rekening met de volgende wachttijd en gemeten roundtrip. Nog niet verwerkte sprintuitslagen verhinderen de vertraging. Drie opeenvolgende geschikte antwoorden nodig voordat vertraagd wordt. Terugval bij verouderde/ontbrekende eigen of peer-RPC, ontbrekende lokale trainerdata, ontbrekende/verouderde geaccepteerde Realtime-telemetrie, ongeldige tijden, RTT boven 250 ms of RPC-fout. Terugval wordt bij de volgende antwoordverwerking bepaald; geen extra netwerkverzoeken of overlap.

De SQL-berekening integreert alleen tijdens sprintintervallen, met vorige meetwaarde en begrensde overlap van 2 s. Vandaar dat geen frequentieverlaging plaatsvindt rond scoringsvensters. Officiele afstand, score en resultaat blijven via RPC. De MP-04d-trigger blijft maximaal per serverseconde per speler publiceren wanneer RPC-samples beschikbaar zijn; geen wijzigingen aan trigger of andere kanalen. Lobby-polling, veiligheidswatchdog (3 s eigen antwoord, 5 s peer, 100 ms controle), validatie, wedstrijdstatus, trainerlease en besturing blijven ongewijzigd. Realtime wordt alleen een extra voorwaarde voor de optimalisatie en blijft geen autorisatie voor trainerbesturing.

Theoretisch bij 57 ms RTT: 557 ms tussen RPC-starten normaal, 857 ms rustig; ca. 35% minder Sprint-RPC in de rustige fase wanneer voortdurend geschikt. Over een hele wedstrijd, met circa 840/1170 s buiten beschermde vensters, is een orde van grootte van 25% minder Sprint-RPC mogelijk (ca. 23% van alle RPC's), vóór overige terugvalvoorwaarden. Geprojecteerd vanuit 224,8/min voor twee vergelijkbare clients komt dit bij optimale geschiktheid rond 173/min uit. Niet gemeten en niet gegarandeerd. De daadwerkelijke winst kan lager zijn.

De HTTP 400 is niet bewezen een afsluitrace. De SQL-bron kan onder andere 'Wedstrijd niet actief' retourneren wanneer de kamer niet langer geldig is. Bij debug verschijnt nu `[GTBVI MP-04d3b] Sprint RPC error` met status, SQLSTATE en een toegestane bekende foutreden (anders unclassified); geen meetgegevens, sessiegegevens, tokens of IDs. De bestaande foutafhandeling wordt niet onderdrukt en er is geen nieuwe retry. De oorzaak moet nog in de praktijk bevestigd worden.

## Uitgevoerde en nog openstaande tests

Uitgevoerd in geisoleerde testomgeving: negen scenario's uit de toegevoegde Vitest-testfile, gecompileerd met de strikte TypeScript-opties uit tsconfig; uitgevoerd met een kleine Node assertion-adapter omdat Vitest en de volledige checkout niet beschikbaar waren. Inclusief de werkelijk gepatchte MP-04d2 telemetriecache met interfaces uit gecontroleerde bron. Alle negen geslaagd. Testen de 14 geometrievarianten, 16 tijdgrenzen, veranderende snelheid, verplaatsingsgelijkheid, canvasclip, dubbele frames/klokcorrectie/reset, alle scoringsvensters, terugval en telemetrie-freshness. Zes aanvullende installer-fixturetests geslaagd: dry run zonder wijzigingen, vier bestanden en idempotentie, onverwacht anker zonder gedeeltelijke wijziging, gedeeltelijke installatie afwijzen, CRLF behouden, gewijzigde geometrie afwijzen. Node syntaxcontrole installer akkoord. Fixturetests zijn geen volledige repositorytests.

Open: GitHub Actions, echte Vitest-run, integrale TypeScript-check/build, browserweergave met echte assets, twee simulatoren, afzonderlijke netwerken/apparaten en fysieke trainers. Test in solo en multiplayer op een stadion en een gewone weg, ook bij veranderende cadans. Controleer start/finish bij ronde 1 en ronde 2, geen verkeer, correcte timer/uitslagen en normaal stoppen. Controleer de lage visuele minimumsnelheid en de tijdelijke gezamenlijke snelheid op een natuurlijk beeld.

Herhaal de netwerkmeting minimaal 5 minuten en bij voorkeur ook een hele Sprint 8. Voor wedstrijdstart in elke console: `sessionStorage.setItem('gtbvi.mp04d.debug','1')`. Stuur de twee summary-regels en eventuele MP-04d3b Sprint RPC error-regel; na afloop `sessionStorage.removeItem('gtbvi.mp04d.debug')`. De bestaande meetmodule blijft intact. Test later ook wegvallende realtime/internetverbindingen en lokale trainerveiligheid.

Roadmap: MP-04d3b na CI/praktijkmeting beoordelen; daarna MP-04e (servergestuurd onderbreken/pauzeren/hervatten), met afzonderlijk ontwerp voor eerlijkheid en bewuste lokale trainerhervatting. AZ-fietster bij tegenstander nog open (profiel-/assetsynchronisatie; oorzaak niet bewezen).
