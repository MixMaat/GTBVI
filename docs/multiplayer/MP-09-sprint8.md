# MP-09 - Sprint 8 multiplayer (HUD-correctie)

## Uitgangspunt

GTBVI 2.0.1, lokale main `07ccfd65bb1c04cb41622a9459189c3605c5646f` (MP-08). De lokale HEAD en bijgehouden origin/main kwamen overeen; de werkboom was schoon. Een rechtstreekse `git ls-remote`-controle is geprobeerd, maar GitHub was niet bereikbaar vanuit de werkomgeving. De bestaande MP-05-downloadcontrole, gelijke-buildcontrole, centrale fietsersregistratie, lobby, Supabase Sprint-RPC, tijdsynchronisatie en matchveiligheid blijven leidend. Geen wijzigingen in SQL, assets, versie, singleplayer, trainerprotocol, weerstand of andere spellen.

## HUD en bediening blijven exact zoals in MP-08

Deze ZIP vervangt de eerdere MP-09-ZIP volledig. De toen toegevoegde stopknop, radiobediening en nieuwe CSS-regels zijn verwijderd. De bestaande TERUG-knop, simulatorbediening, HUD-elementen, opbouw, stijl en reguliere schermteksten zijn behouden. Het oorspronkelijke CSS-bestand van MP-08 is byte-voor-byte meegeleverd om ook een eventueel reeds uitgepakte eerdere MP-09 terug te zetten. Bij ontbrekende/ongeldige meetgegevens of een nog onbevestigde uitslag kan de dynamische tekst/waarde in bestaande HUD-velden afwijken; er worden geen nieuwe elementen toegevoegd. Bij voltooiing blijven de bestaande labels AFGELOPEN, Training voltooid. en TRAINING VOLTOOID in gebruik. Voor volgende multiplayerpatches geldt eveneens: geen HUD- of bedieningswijzigingen zonder voorafgaande expliciete afstemming.

## Wedstrijdregels blijven gelijk

- 150 s warming-up (laatste 10 s voorbereiding), 8 × 30 s sprint; 90 s herstel tussen sprints (laatste 10 s voorbereiding); 150 s cooling-down. Totale wedstrijdduur 19:30 minuten, exclusief gezamenlijke startcountdown.
- De bestaande serverfunctie `gtb_sprint_match_v1` integreert gedurende de sprints de relatieve inspanning (6 × watt / eigen FTP meter per seconde), met bestaande intervalbegrenzing. De UI gebruikt alleen deze serverafstanden voor geld en uitslag. Fietserkeuze, cadans en Realtime-presentatie veranderen de officiële afstand niet. De bestaande trainerbediening en voet-/wielposities blijven onveranderd.
- Bestaande prijzen per sprint: $1.000, $1.200, $1.400, $1.600, $1.800, $2.000, $2.200, $3.000. De winnaar ontvangt de volledige prijs; de andere speler maximaal 80% hiervan, lineair dalend naar nul bij minimaal 20% achterstand. Bij exact gelijke niet-nulafstand krijgen beide 80%; bij twee nulafstanden beide nul. De hoogste cumulatieve opbrengst bepaalt de winnaar; gelijke opbrengst is gelijkspel. Geen nieuwe spelregels.

## MP-09 wijzigingen

- Valideer serverantwoorden (tijd, maximaal twee unieke deelnemers, meetwaarden binnen de bestaande RPC-grenzen, precies acht niet-negatieve eindige afstanden). Controleer de twee verwachte deelnemers. Bij een ongeldig antwoord geen fictieve nulafstand of uitbetaling.
- Bevestig een sprint pas zodra beide officiële sample-rijen de eindtijd van die sprint bereikt hebben. Beide clients passen op dezelfde afstanden dezelfde bestaande geldformule toe. De veiligheidswrapper en UI gebruiken dezelfde eindvoorwaarde: acht bevestigde sprints én verstreken cooling-down volgens een ontvangen serverantwoord. Lokale klok alleen kan geen winnaar bepalen.
- Tussentijdse payout blijft zichtbaar na een sprint; na lokale afloop zonder geldig terminale antwoord verschijnt een verificatiemelding. Bij een definitieve uitslag wordt de RPC-lus gestopt en blijft de uitslag zichtbaar. De bestaande lokale per-sprint-resultaatkeys worden pas na bevestigde voltooiing geschreven; geen wijziging aan een officieel profieltegoed, permanente competitieresultatendatabase of anti-cheatmechanisme. Een afgebroken wedstrijd heeft geen bevestigde einduitslag.
- Gebruik de bestaande conservatieve serverklok van MP-04a voor de fase en lijnen in plaats van bij ieder RPC-antwoord de beeldklok terug te zetten. Bestaande start-/finishlijnen, visuele cadans en MP-04d3b-adaptieve RPC-frequentie blijven behouden.
- Een ontbrekende of ongeldige eigen trainerwaarde wordt niet meer als 0 watt doorgestuurd. Werkelijk gemeten nul watt blijft geldig. Tijdens een kort meetgat loopt de wedstrijdklok door. De bestaande serverintegratie kan een eerdere geldige meting nog maximaal twee seconden meenemen; MP-09 verandert of herberekent die afstand niet. Een langdurige uitval wordt afgehandeld via de bestaande lokale beveiliging (3 s voor RPC, 5 s voor peer, trainer en zichtbaarheid). Geen pauze of automatische hervatting.
- De bestaande TERUG-knop gebruikt ongewijzigd het router-/leave-pad; stopt alle lokale spelrequests en animatie bij verlaten. De andere client stopt na de bestaande geverifieerde statuswijziging/serverafwijzing of watchdog. Een reeds verzonden request kan nog aankomen; er wordt geen nieuwe stop-RPC of gedwongen uitslag uitgevonden. Bij twee clients die vrijwel tegelijk bij het eind van een wedstrijd vertrekken kan de overblijvende client nog geen geldige terminale response hebben; die toont dan geen onbevestigde winnaar. Wacht bij de praktijktest tot beide uitslagen zichtbaar zijn voordat iemand de kamer verlaat.
- Geen audio- of bedieningswijziging ten opzichte van MP-08. Sprint 8 blijft online 1v1; de bestaande besturing schrijft geen nieuw trainercommando.

## Installatie

1. Sluit actieve wedstrijden. Controleer in GitHub Desktop dat main op MP-08 staat en dat er geen ongewenste lokale wijzigingen zijn.
2. Pak uitsluitend deze ZIP uit in de GTBVI-repositoryroot en overschrijf de bestaande bestanden. De patch bevat vier gewijzigde bronbestanden, het ongewijzigde originele CSS-bestand (bewust als herstelbestand), twee testfiles en deze documentatie. Geen installer nodig.
3. Controleer de Git-diff; commit bijvoorbeeld `MP-09: finalize Sprint 8 multiplayer outcomes` en push zelf naar main. Wacht op succesvolle GitHub Actions en de productiepublicatie. Gebruik beide clients op dezelfde actuele build, volgens MP-05.
4. Geen Supabase-actie nodig. Terugzetten: revert alleen de MP-09-commit en laat beide clients weer dezelfde build gebruiken.

## Praktijktest

1. Start een nieuwe online kamer met twee simulatoren, verschillende FTP's en twee verschillende fietsers. Controleer aan beide kanten de gekozen fietsers, fase, startlijn, aftellen, finishlijn en tijdlijn. Laat de wedstrijd uitrijden en vergelijk iedere sprintuitbetaling en de gespiegeld weergegeven eindbedragen. Wacht tot beide clients de einduitslag tonen.
2. Test een gelijk relatief vermogen en ook een duidelijke winnaar; leg de serverafstanden/geldbedragen naast elkaar. Een echte nulmeting mag niet worden verward met ontbrekende meting.
3. Onderbreek enkele meetgegevens, daarna langer. Controleer dat de spelklok niet pauzeert, er geen fictieve nulwaarde wordt doorgestuurd en geen automatisch herstartende trainerbesturing ontstaat. Test de bestaande TERUG-knop als host en als gast (ook tijdens countdown). Afbreken levert geen bevestigde einduitslag.
4. Controleer MP-05 (gelijke builds, aanwezige assets), beide Kluisvormen en een werkelijke mobiele browser. Test vervolgens pas met fysieke trainers.

## Aangepaste multiplayer-roadmap

Op basis van de nieuwe keuze van Harold blijft de bestaande nummering staan; er worden geen bestaande solo-spellen verwijderd.

| Stap | Scope | Status na ontwikkeling MP-09 |
|---|---|---|
| MP-07 | Open de Kluis Co-op | Reeds ontwikkeld |
| MP-08 | Open de Kluis 1v1 | Reeds ontwikkeld |
| MP-09 | Sprint 8 1v1 | Deze patch; praktijktest/CI nog nodig |
| MP-10 | Vluchten | Volgende ontwikkelstap |
| MP-11 | Achtervolging | Daarna |
| MP-12 | Speed multiplayer | Vervalt |
| MP-13 | Eigen Route / Vrij fietsen | Eén gecombineerd onderdeel; niet dubbel implementeren |
| MP-14 | Samen Trainen | Voorlopig niet ontwikkelen |
| MP-06 | Chat | Uitgesteld tot na de gekozen spelintegraties |
| MP-15 | Integrale multiplayer-eindtests | Aan het einde |

## Werkelijk uitgevoerd

- TypeScript: `tsc --noEmit` op de tijdelijke kopie van MP-08 met de gecorrigeerde MP-09-bron en tests: geslaagd.
- Vitest 2.1.9: 395/395 tests in 72 bestanden (multiplayer, Sprint 8, Kluis, downloads en UI). Daarvan 393 tests uit de repository met de patch en twee aanvullende tijdelijke MP-08-HTML-vergelijkingen. Alle twaalf gerichte MP-09-tests eveneens afzonderlijk geslaagd. Twee virtuele clients reden de volledige 19:30 door het bestaande UI-pad met gesimuleerde serverafstanden; gespiegelde uitslag, afbreken via bestaande cleanup, late afhandeling, meetgeldigheid en behoud van de HUD gecontroleerd.
- De twee tijdelijke HTML-vergelijkingen monteerden de letterlijke MP-08-bron en de gecorrigeerde variant, met zowel echte-trainerconfiguratie als simulatorconfiguratie (gesimuleerde meetgegevens), bij mount en met geldige live-metingen. De HTML kwam exact overeen. De DOM-opbouw in de bron en het originele CSS-bestand zijn daarnaast direct vergeleken; de lobby verschilt alleen in de technische afloopconditie en bijbehorende import. De tijdelijke MP-08-vergelijkmodule en tests worden niet in de patch opgenomen.
- Uitgevoerd via Vitest programmatic runner met dezelfde jsdom-configuratie en versieconstante. Voor de bredere run is in de tijdelijke testomgeving alleen een Node 26/jsdom-localStorage-compatibiliteitsbrug gebruikt; die behoort niet tot de patch. Publieke assets zijn vanuit de bestaande repo gelezen.
- Niet uitgevoerd: volledige overige testsuite, productiebuild, live Supabase, fysieke trainers, twee echte browsers of visuele/handmatige mobiele controle. De lokale tests zijn geen bewijs dat de live SQL dezelfde versie heeft. Geen directe wijziging aan GitHub of Supabase, geen versie-bump.
