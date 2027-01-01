# MP-05 — Online downloadcontrole en buildcompatibiliteit

Uitgangspunt: GTBVI 2.0.1, main, na MP-04e1. Geen versieverhoging. Geen wijzigingen in de bestaande trainerveiligheid, wedstrijden, scores, RPC-frequentie, Realtime-kanalen, service-workerlevenscyclus, singleplayer of lokale testlobby's. Geen gezamenlijke pauze/hervatting (MP-04e2 vervalt voorlopig).

## Werking

- Bij online aanmaken/deelnemen controleert de lobby de actieve service worker, de werkelijk geladen JS-entry en het gepubliceerde downloadmanifest. Vergelijk de bestaande 32-cijferige buildhash (hexadecimaal) en appVersion. Een identiek zichtbaar versienummer alleen volstaat niet.
- Bij GEREED en bij START WEDSTRIJD worden de spelbestanden geselecteerd en de bestaande lokale cache-inventaris gecontroleerd. De ontbrekende bestanden worden via de bestaande worker opgehaald (SHA-256-controle door de worker). Na afloop wordt de cache-inventaris opnieuw gecontroleerd. Geen nieuwe cache of downloadprofielen, geen verplicht compleet pakket, geen radiodownload.
- Gedeelde basis/effecten, eigen gekozen omgeving (indien van toepassing), spelmodule en gekozen fietsers van de deelnemers. De vijf stadions hebben deels bestanden uit andere omgevingen nodig. AZ: Alkmaar-publiek; Philips: Eindhoven-lucht en PSV-publiek; De Kuip: Rotterdam-publiek; Colosseum: Italiaans publiek; Roubaix: Frans publiek. Hiervoor is niet de volledige betreffende stad nodig. Vluchten krijgt daarnaast de toepasselijke verkeers-/politie-/spelobjecten. De beide kluisspellen gebruiken de kluismodule in plaats van een straatomgeving.
- Bij het aanmelden van gereedheid geeft de client de build en de huidige deelnemers door. De server bewaart de build bij de speler, controleert de deelnemers en weigert start zonder dezelfde build bij alle deelnemers. De bestaande host-, trainer- en gereedheidscontroles blijven van kracht. De lokale voorbereiding is bovendien vereist voordat de online wedstrijd wordt gemount. Als een eerder geopend browservenster nog oud is, sluit alle vensters van GTBVI; open opnieuw en meld opnieuw gereed. Bij terugkeren naar een oude lobby met een nog gereed gemelde speler: meld eerst niet gereed en vervolgens opnieuw gereed, of maak een nieuwe kamer.
- De host en gast hoeven niet dezelfde optionele achtergronden, radiostations of volledige pakketten te installeren. De vergelijking betreft de gepubliceerde build, niet het lokaal gekozen downloadprofiel. Geen verplichte update, preflight of herlaadactie midden in de wedstrijd. De normale bestaande service-workeractivering blijft ongewijzigd.
- De lobby geeft een waarschuwing als de door de server teruggegeven fietser afwijkt van de lokaal gekozen fietser. De repository bevat al az-female in de toegestane lijst; de precheck toont of dit ook in de live lobbyfunctie staat. De patch schrijft de live fietserslijst bewust niet over. Als de live lijst afwijkt, of de verkeerde fietser nog verschijnt, is een afzonderlijke gerichte correctie nodig.

## Installatie

Plan dit buiten actieve online wedstrijden. Pak ZIP uit over de lokale GTBVI-repository. Open een terminal in de repository:

```sh
node scripts/apply-mp05.mjs --check
node scripts/apply-mp05.mjs
```

Voer het tweede commando alleen uit als de eerste controle slaagt. Het script wijzigt twee bestaande bestanden: src/services/multiplayer/lobby.ts en src/ui/lobby-screen.ts. Nieuwe bronbestanden en de tests zijn al in de ZIP opgenomen. Bronankers en de eerdere veiligheids-/downloadimplementatie worden gecontroleerd voordat iets geschreven wordt. Bij een afwijkend anker niet handmatig forceren. Geef dan de exacte foutmelding en het betreffende actuele bestand door. Een geslaagde herhaling meldt nul gewijzigde bestanden.

### Supabase (vereist, niet door ChatGPT uitgevoerd)

Gebruik de SQL Editor van het bestaande GTBVI-project. Voer de bestanden apart uit, in deze volgorde:

1. `MP-05-01-precheck.sql` (read-only). Verwacht een rij, `security_definer=true`, `authenticated_execute=true`, `anon_execute=false`, `ready_anchor=true`, `ready_write_anchor=true`, `start_anchor=true`, `already_installed=false`. `az_female_present` is informatief, niet een installatievereiste. Bij andere resultaten: stop en lever de output aan. Bewaar zo nodig de actuele functiedefinitie als tekst via `select pg_get_functiondef('public.gtb_lobby_v1(integer,text,text,jsonb)'::regprocedure);` (read-only).
2. `MP-05-02-install.sql` (wijzigt alleen de bestaande lobbyfunctie in een transactie). Het script controleert de live bronankers opnieuw; bij een afwijking wordt de transactie afgebroken. Er worden geen tabellen, grants, bestaande wedstrijd-RPC's, RLS-policies of Realtime-triggers gewijzigd. De bestaande live definitie blijft het uitgangspunt, inclusief eerder aangebrachte verbeteringen.
3. `MP-05-03-verify.sql` (read-only). Verwacht `ready_build_guard=true`, `start_build_guard=true`, `build_stored_per_player=true`, de hiervoor beschreven beveiligingsuitkomsten en een nieuwe fingerprint. `az_female_present` moet gelijk zijn aan de precheck.

Voer vervolgens commit en push uit. Wacht tot CI en de Pages-deployment geslaagd zijn. Sluit alle GTBVI-vensters op beide apparaten en open opnieuw. Tussen SQL-installatie en publicatie is het aanmelden als gereed vanuit een oudere client geblokkeerd; daarom deze uitrol alleen uitvoeren wanneer niemand speelt. Er is geen wijziging aan protocol v1. De live migratie moet ook bij een latere nieuwe database-installatie na de bestaande migraties worden toegepast.

Commit: `MP-05: verify multiplayer release and required cached assets before ready/start`

Rollback indien nodig (buiten wedstrijden): `MP-05-04-rollback.sql` draait uitsluitend de exact herkenbare MP-05-wijzigingen aan de lobbyfunctie terug. Draai daarnaast de frontendcommit terug via GitHub Desktop; publiceer opnieuw. Een eventuele achtergebleven clientBuild in oude lobby-JSON is na rollback inert; gebruik een nieuwe lobby. Verander niet willekeurig de live SQL-functie.

## Verificatie en praktijktests

Uitgevoerd in geisoleerde testomgeving (niet op een live website/database):

- 13 functionele testscenario's van buildcontrole, individuele cachepaden, de 14 synthetisch samengestelde omgevingsmanifesten, hergebruik van stadionbestanden, beide kluisspellen, Vluchten, en deelnemer-/buildchecks: geslaagd. De repo-tests gebruiken Vitest. Lokaal uitgevoerd via een tijdelijke node:test-adapter omdat de volledige repository en Vitest niet beschikbaar waren.
- Strikte TypeScript-controle van de twee nieuwe modules en de test met gecontroleerde interface-fixtures: geslaagd. Niet de volledige geïntegreerde repository.
- 6 gesimuleerde installatietests (dry run, installatie/herhaling, afwijkend bronanker, gedeeltelijke installatie, ontbrekende eerdere patch, CRLF): geslaagd.
- SQL-tekstvervanging en omgekeerde rollback op de drie ankers: gesimuleerd en geslaagd. Geen PostgreSQL-parser of live uitvoering; de SQL-precheck en verificatie blijven vereist.

Niet uitgevoerd: volledige GitHub Actions (incl. Vitest en productiebuild), echte gegenereerde release-manifesten, browser/service-worker- en live Supabase-tests, fysieke trainers. De selectie is gebaseerd op de geraadpleegde main-broncode, niet op een integraal gedownload dist-pakket. De werkelijke omvang van downloads is niet gemeten. De cache-inventaris is geen nieuwe herhash van alle reeds aanwezige bestanden; de bestaande verificatie bij installatie/download is leidend. Browseropslag kan na gereedmelding worden gewist/uitgeworpen en de bestaande renderer kan nog optionele assets lui ophalen. De build-identificatie wordt door de client aangeleverd; de server toetst gelijkheid, niet de authentieke herkomst van de client of daadwerkelijke cache-inhoud. De client controleert de publicatie vooraf. Dit is compatibiliteitscontrole, geen anticheatmechanisme. Een nieuwe release tussen de laatste check en start wordt niet midden in de wedstrijd geforceerd.

Praktisch: maak een nieuwe Sprint 8-lobby met 2 apparaten/simulatoren en verschillende lokaal gekozen omgevingen, liefst AZ Stadion en een straatomgeving, en AZ-fietster bij een van beide. Controleer dat beide de buildstatus zien, dat ontbrekende benodigde bestanden worden voorbereid voordat GEREED verschijnt, dat starten alleen mogelijk is bij gelijke build en dat de tegenstander correct getoond wordt. Test daarna ook Kluis Co-op, Kluis 1v1 en Vluchten. Controleer dat singleplayer en lokale testlobby's blijven werken. Voor een oude-versietest kan een tabblad van voor publicatie openblijven (zonder actieve wedstrijd): oud mag geen nieuwe wedstrijd starten. Sluit alle oude vensters na de test.

Volgende stap: MP-07 Open de Kluis Co-op. MP-06 chat na MP-14, voor MP-15. MP-04e2 pauzeren/hervatten voorlopig niet uitvoeren. AZ-stadion sprintlijnen bij multiplayer blijven een praktisch controlepunt.
