# MP-07 — Open de Kluis Co-op

Uitgangspunt: GTBVI 2.0.1, MP-04e1 en MP-05 (inclusief structurele fietsersregistratie). De versie en workflows veranderen niet. MP-04e2 (gezamenlijk pauzeren/hervatten) blijft vervallen. MP-06 (chat) blijft uitgesteld tot na MP-14.

## Broncontrole en afbakening

Geraadpleegd: openbare main-bronweergaven op GitHub, in het bijzonder `src/ui/multiplayer-vault.ts`, `src/services/multiplayer/vault-coop.ts`, de drie bestaande kluismodellen en de bestaande veiligheidsmodule/lobby; daarnaast de eerdere MP-04e1- en MP-05-patches. Een actuele volledige checkout was in de testomgeving niet mogelijk. Niet alle openbare bestanden waren aantoonbaar op hetzelfde patchniveau. De Reviewstudio kon niet volledig worden geraadpleegd. Gebruik daarom de onderstaande gecontroleerde lokale installatie. Er is niets naar GitHub of Supabase geschreven.

De host berekent al de gezamenlijke kluisstatus met het bestaande combinatiemodel. De andere speler leest deze via de bestaande RPC. De eerdere ontbrekende-meetgegevensroute bevroor de klok; dat is voor multiplayer ongewenst. De bestaande versiesynchronisatie, rollen, lokale trainerbesturing, moeilijkheidsniveaus, cadanscodes, vermogenszone, buitberekening bij geldige metingen en graphics worden hergebruikt. Er is geen nieuw spelmodel of tweede lobby.

## Wijzigingen

- `src/services/multiplayer/coop-progress.ts`: controleert de twee vereiste rolmetingen. Nul is geldig. Ontbrekende, negatieve, niet-eindige, gestopte, toekomstige en te oude metingen zijn niet geschikt voor scoreberekening. De bestaande 2 s spelmetingsgrens houdt nu ook rekening met de gemeten roundtrip en de tijd sinds ontvangst. Dit is conservatief; geen exacte netwerkvertraging.
- Bij ontbrekende metingen loopt de hostfaseklok door zonder nieuwe buit, deurvoortgang of codevoortgang door die metingen. De bestaande faseovergangen blijven van toepassing (bijvoorbeeld de deur sluit als de tijd verstreken is). Na een lusonderbreking van meer dan 1 s wordt de gemiste tijd niet achteraf met een enkele meting beloond. De bestaande singleplayerlogica blijft intact.
- Bij actuele metingen blijft het bestaande combinatiemodel leidend; beide spelers moeten dezelfde nieuwe moeilijkheid kiezen. De gast berekent geen concurrerende score.
- `src/ui/multiplayer-vault.ts` (via installer): Co-op krijgt een wachtmelding in plaats van een gezamenlijke pauzemelding. Stoppen maakt de lokale trainer direct vrij, blokkeert nieuwe actieve meetverzoeken en verstuurt alleen nog een stopstatus. De medespeler reageert op een ontvangen stopstatus. De host publiceert de bestaande terminale status en beide spelers gebruiken die voor de eindweergave. Bij serverafwijzing of een niet bevestigde stop wordt geen bevestigd gezamenlijk resultaat getoond. De stopwachtperiode is 5 s, gecontroleerd tussen verzoeken; een al lopend verzoek kan de feitelijke bevestigingstijd verlengen. Na een terminale status wordt geen tweede stop vanuit deze UI verstuurd. De gedeelde veiligheidswrapper blijft leidend.
- 1v1 gebruikt dezelfde UI, maar behoudt de bestaande spelberekening en stop-/pauzelogica; die modus wordt afzonderlijk behandeld in MP-08. Geen wijzigingen in Sprint 8, andere spellen, assets, muziek, singleplayer of RPC-interval.
- Geen SQL-migratie. De bestaande serverfunctie valideert kamer en host; deze patch maakt de server niet onafhankelijk verantwoordelijk voor het berekenen van de kluisbuit. Geen nieuwe permanente resultaatstabel of beloningsuitkering. Betrouwbare opslag en servervalidatie van officiële resultaten blijven aandachtspunten.

## Installatie

1. Zorg dat MP-05 structurele fietsersregistratie in de lokale code aanwezig is en bijbehorende Supabase-migratie is geverifieerd. De installer kan de live SQL niet controleren. Maak geen nieuwe wedstrijden aan tijdens de update.
2. Pak de ZIP uit over de hoofdmap van de repository. De vier bestanden uit de ZIP zijn nieuw. Voer vanuit de hoofdmap `node scripts/apply-mp07.mjs --check` uit. Deze controle schrijft niets naar bestaande bronbestanden.
3. Bij akkoord: `node scripts/apply-mp07.mjs`. Dit wijzigt één bestaand bestand (`src/ui/multiplayer-vault.ts`). Controleer de Git-diff; er is geen versie- of workflowwijziging. Bij een afwijkend bronanker, ontbrekende eerdere patch of gedeeltelijke installatie stopt het script. Stuur dan de foutmelding; pas niet blind aan. Een herhaalde succesvolle installatie doet niets.
4. Commit en push via GitHub Desktop. Voorgestelde commit: `MP-07: keep co-op clock running and coordinate safe match stop`.
5. Controleer CI en publicatie. Geen Supabase-installatie voor MP-07. Open beide clients opnieuw na publicatie en start een nieuwe lobby.

## Tests daadwerkelijk uitgevoerd

- 11 functionele scenario's in `tests/multiplayer/mp07-vault-coop.test.ts` met een tijdelijke Node/assert-adapter voor Vitest en gereconstrueerde bronafhankelijkheden. Alle geslaagd. Testadapter en reconstructie worden niet meegeleverd. De tests in de patch importeren Vitest zelf.
- Strikte TypeScript-controle (`--strict --noUncheckedIndexedAccess`) van de nieuwe helper en tests; ook een gereconstrueerd UI-fragment na toepassing van de installer. Geslaagd.
- 7 geïsoleerde installatiescenario's: dry-run, toepassing, herhaling, onverwachte bron, gedeeltelijke wijziging, CRLF en ontbrekende MP-05-voorwaarde. Alle geslaagd. De fixture is afgeleid van de openbare bronweergave; geen integrale checkout.
- Niet uitgevoerd: echte Vitest-suite, volledige TypeScript-check/productiebuild, live Supabase, twee browsers, fysieke trainers, Reviewstudio-integratie. Geen gemeten prestatieclaim.

## Praktijktest (twee simulatoren)

- Maak Open de Kluis Co-op aan met twee actuele clients. Kies een vermogensspeler en cadansspeler. Controleer rollen, warming-up, doelen, gedeelde deurstand en buit. Test daarna ook met omgekeerde rollen.
- Tijdens een kluis: wissel van correct naar onjuist vermogen/cadans. Controleer bestaande voortgang en alarmgedrag. Stop met trappen: tijd blijft lopen, nul is een meting. Ontbrekende metingen zijn een andere situatie; in de korte periode waarin de veiligheidswrapper nog geen afbreking vereist, hoort de klok niet te pauzeren.
- Kies in herstel eerst twee verschillende moeilijkheden en daarna beide dezelfde. Controleer dat beide clients dezelfde volgende moeilijkheid ontvangen.
- Stop eerst als gast via STOP SAMEN, daarna in een nieuwe wedstrijd als host. Bevestigde eindresultaten moeten gelijk zijn qua buit en kluisnummer, en het aandeel moet kloppen. Bij onbereikbare server mag geen bevestigde uitslag worden voorgespiegeld. Controleer lokale trainerbesturing en dat een nieuwe lobby weer mogelijk is.
- Test kort verbindingsverlies alleen met simulatoren. Bestaande veiligheidsafhandeling mag niet uitgeschakeld zijn. Geen automatisch opnieuw activeren van een vrijgegeven trainer.

## Nog open

MP-05 live-verificatie en CI van structurele fietsersregistratie zijn niet opnieuw bevestigd; de lokale installatiecontrole is verplicht. De AZ-fietster en sprintlijnen blijven afzonderlijke eerdere praktijktestpunten. MP-07 is pas integraal gevalideerd na CI en praktijkcontrole; MP-08 behandelt 1v1. Meer uitgebreide netwerk-, resultaat- en fysieke trainertests blijven bij de verdere multiplayerontwikkeling en MP-15.

## Compatibiliteitscorrectie voor de geïnstalleerde MP-05 (06894cb)

Deze MP-07-installatiecontrole is afgestemd op de bestaande structurele MP-05-fietsersregistratie in main: `src/ui/rider-choice.ts`, met `src/services/multiplayer/rider-id.ts` als ID-validator. Het script controleert ook dat sprites, lokale lobby en downloadselectie de centrale registratie gebruiken. Het verwacht niet langer het alternatieve bestand `src/shared/rider-catalog.ts`. Installeer geen tweede MP-05-patch en maak geen vervangende rider-catalog aan. De al geverifieerde dynamische Supabase-functie blijft intact.

Als de oorspronkelijke MP-07-bestanden al zijn uitgepakt, overschrijf alleen de twee bestanden uit deze compatibiliteits-ZIP. Laat de eerder geleverde `coop-progress.ts` en `mp07-vault-coop.test.ts` staan. Voer vervolgens opnieuw `node scripts/apply-mp07.mjs --check` uit. Verwacht vóór installatie: 1 bestaand bestand gereed, niets geschreven. Daarna `node scripts/apply-mp07.mjs`: 1 bestaand bestand gewijzigd. Opnieuw --check: 0 bestaande bestanden gereed. Commit de vier oorspronkelijke MP-07-bestanden inclusief deze correcties én het door het script gewijzigde multiplayer-vault.ts.

Aanvullende controles werkelijk uitgevoerd op een tijdelijke kopie van de lokale main (HEAD en lokaal origin/main 06894cb8863c9cf412f98632b929d9cad1ba6f85) met de vier uitgepakte MP-07-bestanden:
- Dry-run, installatie en herhaalde dry-run: geslaagd.
- Volledige TypeScript-typecontrole: geslaagd.
- Werkelijke Vitest-tests: 223/223 geslaagd in 29 testbestanden (multiplayer en vault, waaronder de 11 MP-07-tests).
- Geen productiebuild, volledige testsuite, live multiplayerduel of fysieke trainer getest. Geen wijzigingen aan de echte repository of live Supabase uitgevoerd; de actuele remote main is niet onafhankelijk opgehaald.
- De compatibiliteitscorrectie wijzigt alleen de installatievoorwaarden en documentatie, niet de MP-07-spellogica. De praktijktests hierboven blijven noodzakelijk.
