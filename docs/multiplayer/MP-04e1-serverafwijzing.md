# MP-04e1 - centrale verwerking van serverafwijzing

Basis: GTBVI 2.0.1, main, MP-04d3b + CI-hotfix (CI groen volgens Harold). Deze stap maakt de bestaande servergestuurde controle van wedstrijdgeldigheid en de afhandeling van gameplay-RPC-afwijzingen consistent. Er komt geen nieuwe database-statusmachine in deze patch. De bestaande v1-wedstrijdreferentie (kamer + starttijd + spel) blijft leidend. Pauzeren, hervatten, permanente wedstrijdstatus, tijdcorrectie en resultaten bij onderbreking volgen in MP-04e2 (eventueel technisch opsplitsen indien nodig).

## Installatie

1. Pak de ZIP uit over de lokale GTBVI-repository met behoud van mappenstructuur.
2. Vanuit de repository: `node scripts/apply-mp04e1.mjs --check`.
3. Bij een geslaagde controle: `node scripts/apply-mp04e1.mjs`.
4. Controleer de wijzigingen in GitHub Desktop, commit en push.
5. Laat GitHub Actions de volledige testset, typecheck en productiebuild draaien.

Commit: `MP-04e1: route authoritative match rejections through shared safety teardown`.

Geen SQL-installatie, versie- of workflowwijzigingen. Geen GitHub- of live Supabase-writes uitgevoerd. Het publieke GitHub-overzicht en package.json waren toegankelijk, maar de verschillende publieke codeweergaven waren niet synchroon (onder andere multiplayer-sprint.ts en online.ts toonden oudere code). Een directe checkout/raw-download naar de testcontainer was niet mogelijk. Gebruik daarom een gecontroleerd installatiescript op de lokale actuele code. De scriptankers zijn gebaseerd op de ingeziene bestaande code, de eerder geleverde MP-04d3b-integratie en de groene CI-melding van de gebruiker. Bij een afwijkend anker stopt het script voordat het bestaande bronbestanden wijzigt. Stuur dan de foutmelding en het specifiek genoemde bestand; niet handmatig omzeilen. Het script wijzigt drie bestaande bestanden, behoudt overige inhoud, controleert voor schrijven en maakt tijdelijke backups; herhaalde uitvoering rapporteert nul wijzigingen. Nieuwe bestanden worden door uitpakken toegevoegd.

## Gedrag en afbakening

MP-04c gebruikt al de gevalideerde lobby-read plus Realtime-hints voor de servergestuurde controle op dezelfde wedstrijd. MP-04e1 houdt dit mechanisme aan en gebruikt dezelfde MatchSafety-trip en bestaande mountOnlineMatch-opruiming wanneer een gameplay-RPC expliciet afwijst. Alleen HTTP 400 + SQLSTATE P0001 + een exact bekende, RPC-specifieke melding geldt als serverafwijzing. Sprint: `Wedstrijd niet actief` of `Geen deelnemer`. Co-op/1v1 (gedeelde adapter) en Vluchten: `Invalid room`. De publiek ingeziene SQL-bestanden bevestigen de meldingen; live SQL-versies zijn niet opnieuw gecontroleerd. De classificatie betreft ongeldigheid voor deze client, niet bewijs van een officieel voltooid resultaat. Andere fouten (inclusief onbekende 400, payloadfouten, 401, 503 en netwerkverlies) behouden de bestaande afhandeling en watchdog.

De wrapper zet de terminale vlag voor het trippen; de bestaande trainerlease wordt indien actief vrijgegeven, de bestaande UI-opruiming stopt de spel-loop, monitor en statuswatcher. Ook een later cleanup-stop wordt niet meer naar een reeds afgewezen wedstrijd gestuurd. Een late reactie na lokale teardown veroorzaakt geen tweede trip, nieuwe trainerbesturing of herstart. Een normale succesvolle voltooiing behoudt het bestaande resultaatpad. De bestaande statuswatcher roept dezelfde terminale methode aan wanneer de bestaande identiteitscontrole een ongeldige wedstrijd vaststelt. Er wordt geen status uit onbevestigde Realtime-payloads afgeleid. Geen nieuwe RPC's, wijzigingen aan timing, afstand, score, beloningen, trainerbesturing of beveiligingstermijnen (3 s eigen, 5 s peer, 100 ms controle). MP-04d3b-adaptieve RPC-frequentie, verkeersverbod en sprintlijnweergave zijn onaangetast.

De HTTP 400 uit de praktijktest (`P0001`, `Wedstrijd niet actief`) kan nog eenmaal zichtbaar zijn: een RPC die al onderweg is terwijl de andere speler de kamer verlaat kan door de server worden geweigerd. Dat is een correct beschermingsmechanisme. Deze patch stopt verdere gameplay-RPC's zodra die afwijzing ontvangen is; hij elimineert niet iedere race of reeds onderweg zijnde aanvraag. De exacte serverreden kan ook een andere ongeldigheidsvoorwaarde zijn. Geen fout onderdrukking; bestaande Sprint-diagnostiek blijft.

## Praktijk en vervolg

MP-04d3b: CI groen volgens gebruiker; gemeten Sprint-RPC 104,3 naar 79,7/min (-23,6%), totaal 112,4 naar 87,5/min (-22,2%), een HTTP 400 bij afsluiten, nul transportfouten. Beide meetperioden zijn niet identiek in duur/spelfase; cijfers zijn indicatief voor die tests. Stadion in singleplayer verbeterd volgens gebruiker, multiplayer AZ-lijn nog niet bevestigd. Mogelijke oude sessie of codecache is niet bewezen. Herstart beide browsers/vensters en voer een harde refresh uit voordat een nieuwe multiplayerkamer wordt aangemaakt; test AZ opnieuw. Geen grafische wijziging in MP-04e1. Fietserkeuze AZ bij tegenstander blijft open.

Gerichte praktijktest: twee simulatoren, nieuwe Sprint 8-kamer, laat speler A vertrekken terwijl B actief blijft. Controleer veilige afsluiting op B, geen herhaalde gameplay-RPC's na afwijzing, geen automatische herstart. Herhaal met omgewisselde rollen; controleer dat een nieuwe wedstrijd wel bewust gestart kan worden. Indien mogelijk ook Kluis en Vluchten. Een eerste 400 is toegestaan. Volledige normale wedstrijdfinish, netwerkonderbreking en fysieke trainerveiligheid blijven open. Geen test met fysieke trainers uitgevoerd.

## Testverantwoording

- Zeven scenario's uit nieuwe Vitest-file uitgevoerd in geïsoleerde omgeving met een kleine asynchrone Node-assertion-adapter (geen echte Vitest-run). De ingeziene MatchSafety-bron is gereconstrueerd voor die testomgeving en via het installatiescript gepatcht; het trainerinterface is een minimale teststub. Alle zeven scenario's geslaagd: exacte classificatie, onbekende fouten, directe trip/vrijgave en blokkade, transient herstel binnen bestaande watchdog, vertraagd antwoord, late afwijzing na stop en normale voltooiing/cleanup.
- Strikte TypeScript-compilatie van gepatchte MatchSafety en nieuwe classificatiemodule met teststub geslaagd.
- Installatie-fixtures: dry run met drie wijzigingen, toepassen, idempotentie, gedeeltelijke installatie weigeren zonder bronwijzigingen; geslaagd. Online/UI-fixtures bevatten bronankers en geen volledige implementatie. Node syntaxcontrole script geslaagd.
- Niet uitgevoerd: echte Vitest, volledige checkout/typecheck/build, browser, live Supabase, fysieke trainers. CI moet de echte integratie bevestigen. Er is geen nieuwe persistentie, geen pauze- of hervatfunctionaliteit en geen bewijs van volledige servergestuurde resultaatstatus.

Roadmap: MP-04e1 centraal afsluiten; MP-04e2 onderbreken/pauzeren en veilig hervatten met tijd-/eerlijkheidsregels en gerichte integrale tests. Alleen verder opdelen als concrete technische afhankelijkheden dat vereisen. Daarna MP-05 en verder.
