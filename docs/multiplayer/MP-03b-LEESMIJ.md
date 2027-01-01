# MP-03b - Gemeenschappelijke wedstrijdbeveiliging en kort verbindingsherstel

Basis: GTBVI 2.0.1, MP-03a (door gebruiker bevestigd: GitHub CI groen, Supabase-rejoincorrectie aanwezig). Dit is de lokale veiligheidsintegratie van MP-03b. Gecoördineerd pauzeren en handmatig hervatten van een wedstrijd nadat de trainerlease is vrijgegeven, is bewust nog niet geïmplementeerd.

## Installatie: eerst uitpakken, daarna twee gerichte bronwijzigingen toepassen

1. Pak de ZIP uit over de lokale GTBVI-repository. De ZIP bevat vijf nieuwe bestanden; geen bestaande bestanden worden rechtstreeks overschreven.
2. Open een terminal in de repositoryroot (bijvoorbeeld GitHub Desktop > Repository > Open in Command Prompt, of PowerShell in de map met package.json).
3. Voer eenmaal uit:

   ```sh
   node scripts/apply-mp03b.mjs
   ```

   Verwacht: `MP-03b: 2 bestaande bestanden gewijzigd.` Bij herhaling: `0 bestaande bestanden gewijzigd.` Node is alleen nodig om dit installatiescript uit te voeren; geen npm-installatie of nieuwe dependency nodig. Het script wijzigt uitsluitend online.ts en lobby-screen.ts. Het controleert versie, MP-03a-import, en alle unieke bronankers voordat een bestaand bestand wordt geschreven. Als een anker ontbreekt: niet forceren, deel de foutmelding en de twee lokale bronbestanden. Het ZIP bevat bewust geen volledige vervangende versies van deze twee bestanden: de GitHub-webweergave van online.ts liep nog achter op de bevestigde MP-03a.
4. Controleer in GitHub Desktop de diff: vijf nieuwe en twee gewijzigde bestanden. Commit bijvoorbeeld `MP-03b: guard online matches and fail closed on trainer or network loss` en push naar main. Geen workflow- of versiewijziging.
5. Laat de bestaande GitHub Actions de volledige testsuite, typecheck en productiebuild draaien. Test daarna eerst met twee simulators, niet direct met fysieke trainers.

## Bestanden

- `src/services/multiplayer/match-safety.ts` - generieke lokale wedstrijdbeveiliging, lease-wrapper en exchange-wrapper.
- `src/ui/online-match-safety.ts` - controle van wedstrijdreferentie, lifecycle, achtergrond en opruimen.
- `tests/multiplayer/mp03b-match-safety.test.ts` - 24 nieuwe testscenario's.
- `scripts/apply-mp03b.mjs` - eenmalige, gecontroleerde integratie op de lokale actuele bronnen.
- `docs/multiplayer/MP-03b-LEESMIJ.md` - dit document.

Het script brengt uitsluitend gerichte wijzigingen aan in `src/services/multiplayer/online.ts` (readMatch) en `src/ui/lobby-screen.ts` (gemeenschappelijke wrapper voor alle online wedstrijdstarts). De lokale testkamers en singleplayer gebruiken de bestaande route. Geen wijziging aan spelmodellen, regels, assets, beloningen, DeviceManager, trainerdriver of Supabase. Het huidige online Sprint 8 gebruikt geen besturingslease; de guard bewaakt daar de wedstrijd en de trainerverbinding, niet een niet-bestaande ERG/SIM-lease.

## Beoogd gedrag

- Vóór het starten: bevestig met een actuele RPC `read` (geen `join`, geen reset) dezelfde kamercode, starttijd, host, instellingen, deelnemers, FTP, gereedstatus en trainerkeuze. Een te laat of verouderd antwoord opent geen wedstrijd. Sprint 8 controleert opnieuw vóór de eerste wedstrijdmeting, omdat het spel al tijdens de countdown wordt gemount. Er zijn geen extra periodieke serververzoeken tijdens de wedstrijd.
- Korte onderbreking: de bestaande polling kan de volgende reguliere meting versturen binnen dezelfde match (kamer + starttijd), met dezelfde MP-03a-identiteit. Geen herhaling van het vorige verzoek of herstart. Een eerdere lokale lease mag alleen actief blijven zolang de veiligheidsvoorwaarden geldig zijn en de bestaande DeviceManager-watchdog deze niet heeft vrijgegeven.
- Lokale communicatie: 3 s vanaf de laatste voldoende actuele eigen wedstrijdmeting; mede-spelers: 5 s vanaf de laatste voldoende actuele meting van alle verwachte deelnemers. De grens is gebaseerd op een monotone lokale klok en conservatief gecorrigeerd voor de roundtrip en de leeftijd van servermeetgegevens. Controlefrequentie 100 ms; bij een opgeschorte browser zijn deze geen gegarandeerde fysieke stoptermijnen. Een verlopen deadline kan niet worden hersteld met een laat antwoord. Tijdens een bevestigde countdown wordt de wedstrijdmeting pas vanaf de start verwacht; verborgen tabblad of trainerverlies blijven wel actief bewaakt.
- Bij overschrijding of verlies van trainer/lease: beëindig lokaal, geef de aanwezige lease vrij via de bestaande DeviceManager en roep bestaande cleanup aan. Achtergrond/pagehide beëindigt eveneens. De vrijgegeven lease wordt niet opnieuw geactiveerd. Geen nieuwe lease vanuit een netwerkbericht. De UI geeft de reden en verwijst naar TERUG voor een nieuwe wedstrijd.
- Normale afloop of expliciete stop: de bestaande spelafhandeling blijft verantwoordelijk voor het resultaat. De wrapper maakt onderscheid tussen normale release en een veiligheidsstop. Een cleanup-stopbericht is best-effort en wordt niet naast een nog lopende meting verstuurd. De medespeler kan bij ontbrekende berichten zelf op de peerdeadline beëindigen. Een al in-flight serververzoek kan nog op de server worden verwerkt; een laat antwoord kan lokaal geen nieuw trainercommando of actieve wedstrijd meer veroorzaken.
- De guard kent geen vaste lijst van spelnamen of vaste twee-spelerlimiet; de huidige v1-lobby en server hebben die beperkingen nog wel. Nieuwe speladapters kunnen dezelfde module gebruiken mits zij dezelfde lifecycle-, liveness- en leasecontracten volgen.

## Supabase

Geen nieuwe SQL-query of databasewijziging nodig. De reeds geïnstalleerde MP-03a-rejoincorrectie behouden. De extra read-opdracht gebruikt de bestaande geauthenticeerde lobby-RPC; die houdt zoals voorheen ook de touched-tijd van de kamer bij. Er is niets aan de live database gewijzigd.

## Gecontroleerd in deze ontwikkelomgeving

- 24 nieuwe MP-03b-testscenario's; alle 24 geslaagd.
- 34 eerdere MP-01/02/03a-testscenario's opnieuw uitgevoerd; totaal 58/58 geslaagd.
- Strikte TypeScript-controle geslaagd tegen de nieuwe productiecode, eerdere patchcode, overgenomen interface- en lobbybron en een kleine integratiefixture met de drie waargenomen lobby-aanroeppunten en hun signatures. Geen integrale typecheck van de volledige repository.
- Tests lokaal via Node 22.16 en node:test uitgevoerd; in de ZIP staan Vitest-tests. Alleen in de lokale testomgeving is de runnerimport gewijzigd en zijn relatieve extensies toegevoegd. Voor browserlifecycle-tests zijn EventTarget-stand-ins geïnjecteerd; dit is geen echte browsercontrole.
- Installatiescript: gecontroleerd tegen de MP-03a online.ts en de waargenomen lobby-aanroepen in een fixture; herhaling is idempotent en een afwijkend bronanker laat beide bronbestanden ongewijzigd.
- GitHub-repository publiek leesbaar en package.json toont 2.0.1. De openbare webweergave van online.ts toont nog de oudere MP-02-authenticatie. Rechtstreekse Git/Raw-download is niet beschikbaar (DNS). Daarom: geen onvoorwaardelijke vervanging van huidige bronbestanden.
- Niet uitgevoerd: volledige GitHub-tests, Vite-build, integrale browserwedstrijden, live Supabase, werkelijke netwerklatency/uitval en fysieke trainertests.

## Praktijkacceptatie na groene CI

Gebruik eerst twee simulatorclients in afzonderlijke browsers of apparaten, met verschillende online sessies.

1. Start Kluis Co-op, 1v1, Sprint 8 en Vluchten normaal; controleer start, trainerstatus, normale afloop, stop en terug. Controleer ook een lokale testkamer en een singleplayerspel op regressies.
2. Korte netwerkonderbreking tijdens de rit (bijvoorbeeld circa 1 s), zonder leaseverlies: zelfde wedstrijdreferentie; geen herstart, dubbele uitbetaling of onverwachte weerstand. Herstel is afhankelijk van de duur tot de volgende geslaagde meetuitwisseling, niet alleen de duur van de internetonderbreking.
3. Langere onderbreking: beide clients stoppen volgens de lokale/peerbewaking; geen automatische hervatting na reconnect. Een al verzonden RPC kan nog zijn verwerkt. Controleer dat geen nieuw actief spel wordt gemount.
4. Verbreek de trainerverbinding of verberg het tabblad tijdens countdown en tijdens spel; controleer dat een vrijgegeven lease niet herleeft. Controleer vertrek tijdens een lopend RPC-antwoord.
5. Test normale afloop en eventuele revanche bij Vluchten, inclusief een nieuwe startreferentie. Controleer dat normale resultaten niet als netwerkfout worden behandeld.
6. Pas na geslaagde simulatorproeven gecontroleerde fysieke tests: laag doelvermogen, vrije stopmogelijkheid en verifieer op de trainer zelf dat weerstand/ERG-besturing veilig wordt vrijgegeven. De softwaretimeout is geen hardwaregarantie.

## Openstaand

Het huidige serverprotocol heeft nog geen gemeenschappelijke autoritatieve pauze-/hervatstatus, duurzame wedstrijd-ID, deelnemersstatus na browserreload of gegarandeerd exactly-once resultaatbeheer. Daarom is een veiligheidsstop in deze patch definitief voor de betreffende lokale wedstrijd. Het handmatig hervatten van dezelfde wedstrijd na leaseverlies vraagt een gesynchroniseerde serverstatus en een expliciet nieuwe lokale lease, met gecontroleerde spelmodelhervatting. Neem dat samen met MP-04 op; MP-03b is nog geen volledige wedstrijdherstelimplementatie. Geen automatische hostovername, herladen van de browser of rearm.
