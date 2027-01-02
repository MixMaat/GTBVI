# MP-05 — Structurele fietsersregistratie

## Aanleiding en oplossing

De frontend kende AZ al. De live lobbyfunctie accepteerde alleen elf vaste ID's (zonder AZ), zodat de tegenstander voor AZ het standaarduiterlijk kreeg.

- `src/ui/rider-choice.ts` is de enige registratie van **selecteerbare** fietsers: ID, label en letterlijke, door Vite gebundelde asset-URL. Menu, badges, sprites en downloads delen deze registratie.
- De lokale testlobby en Supabase accepteren een cosmetische string van 1–48 tekens: kleine ASCII-letters/cijfers en enkele koppeltekens tussen segmenten, beginnend met een letter. Geen URL's, spaties, underscores, paden of hoofdletters. Ontbrekend of ongeldig wordt `player`.
- Een syntactisch geldige onbekende ID mag door de lobby worden opgeslagen maar wordt nooit als bestandspad gebruikt. De frontend rendert een bekende fallback. Sprint 8 gebruikt player voor een onbekende ID; oude kamers zonder keuze behouden de bestaande Maya-rivalfallback. Vluchten behoudt de rolgebonden politie- en vluchterweergave.
- De MP-05-downloadcontrole gebruikt geregistreerde URL's (ook voor de fallback), en de bestaande manifest-, cache-, deelnemers- en gelijkebuildcontrole blijft ongewijzigd.
- De manifestgenerator groepeert `cyclist-*` automatisch. Geen extra manifestregistratie.
- De vaste solo Sprint 8-tegenstanders met hun eigen rondes, dialogen en vermogensprofielen zijn geen lijst van selecteerbare spelers en blijven ongewijzigd. Ook de rolgebonden politie-/DSI-sprites blijven buiten de selecteerbare registratie.
- Broncontrole: profielkeuze wordt doorgegeven aan de UI/renderer en downloadselectie. De officiële spelmodellen, match-RPC's, vermogens-/afstandsinvoer, trainerbesturing, scores en beloningen gebruiken geen gekozen uiterlijk. De enige SQL-ridergebruikspunten in de reguliere Supabase-bestanden zijn de lobbyregistraties; de oude vaste lijsten daarin zijn vervangen. De SQL-migraties hieronder bevatten de oude lijst alleen als veiligheidsanker/rollback.

## Uitrol

Uitgangspunt: lokale main en lokale origin/main op 0c86c2785db8f6900a9ca1ee1d2205653c357835 (MP-05; versie 2.0.1). GitHub was niet rechtstreeks bereikbaar; controleer dat de actuele remote main overeenkomt voordat je bestanden overschrijft. Bij afwijkingen eerst de verschillen beoordelen. Geen versieaanpassing.

Voer de uitrol uit zonder actieve multiplayerwedstrijden of lobby's.

1. Open Supabase SQL Editor. Voer alleen `MP-05-riders-dynamic-01-precheck.sql` uit.
2. Vereist: baseline_match=true, security_definer=true, authenticated_execute=true, anon_execute=false, mp05_build_guards=true. Variant moet mp05-11 of hotfix-12 zijn. Noteer variant en fingerprint. Bij dynamic met dynamic_installed=true is de migratie al geïnstalleerd; ga naar verificatie. Bij een andere uitkomst niets installeren en het resultaat aanleveren.
3. Voer `MP-05-riders-dynamic-02-install.sql` uit. De install controleert opnieuw de eerdere, geverifieerde MP-05-fingerprint 52fa77f29bd2fb5fcc97c7f356d2a868 na normalisatie van de whitelist. Alleen de ene ID-validatie-expressie kan wijzigen. Een afwijkende functie leidt tot een exception en geen wijzigingen.
4. Voer `MP-05-riders-dynamic-03-verify.sql` uit. Verwacht: variant=dynamic, baseline_match=true, security_definer=true, authenticated_execute=true, anon_execute=false, mp05_build_guards=true, old_count=0, hotfix_count=0, dynamic_count=1, dynamic_installed=true. De volledige definitie krijgt bewust een nieuwe fingerprint.
5. Pak de ZIP uit over de overeenkomstige GTBVI-bestanden en commit/push zelf. Suggestie: MP-05: centralize rider asset registry and allow safe future rider IDs. Wacht op GitHub Actions en open de bijgewerkte GTBVI-build op beide apparaten.
6. Praktijktest: maak een nieuwe Sprint 8-kamer met AZ op apparaat A en PSV op apparaat B. Controleer aan beide kanten beide badges, geen afwijkend-serverprofielmelding, gereed/start zonder ontbrekende bestanden, en beide fietsers in de wedstrijd. Herhaal met omgewisselde rollen. Controleer dat een oude build niet gereed kan worden met een nieuwe build.
7. Test Vluchten en Vault met de bestaande rollen/uiterlijken. In bestaande lobby's wordt een vroeger opgeslagen player-ID niet automatisch omgezet naar AZ; maak een nieuwe kamer.

**Let op:** de twee bijgewerkte SQL-bestanden in de map `supabase/` zijn definities voor de broncode, NIET de migratie voor de live database. Voer ze niet opnieuw uit in de live omgeving: daardoor kunnen latere MP-wijzigingen verloren gaan. Gebruik uitsluitend de vier specifieke migraties in deze map. De eerdere losse AZ-hotfix is niet meer nodig.

## Terugzetten

Voer indien nodig `MP-05-riders-dynamic-04-rollback.sql` uit, uitsluitend na een geslaagde dynamic-precheck en zonder actieve lobby's. Bij oorspronkelijke variant mp05-11 laat je restore_az=false; bij oorspronkelijke variant hotfix-12 zet je restore_az=true in het rollbackscript. Het script stopt bij een afwijkende functie. Verifieer opnieuw met precheck: juiste eerdere variant, baseline_match=true en dynamic_installed=false. Zet zo nodig ook de frontendbestanden terug via een Git-revert van deze patch, niet via een oude bootstrap-SQL.

## Voortaan een fietser toevoegen

1. Voeg de nieuwe 1536 × 768 WebP-spritesheet (4 × 2 cellen van 384 × 384) toe aan `src/assets/sprites/cyclist-<id>-pedals.webp`.
2. Voeg één regel toe in riderRegistry in `src/ui/rider-choice.ts`, bijvoorbeeld:

   'feyenoord-female': { label: 'Feyenoord-wielrenster', sheet: new URL('../assets/sprites/cyclist-feyenoord-female-pedals.webp', import.meta.url).href },

3. Gebruik een geldig uniek ID; publiceer een nieuwe build op de gebruikelijke manier. De menu-optie, animatie, badge en multiplayerdownloadselectie volgen automatisch. Geen Supabase-aanpassing, extra lijst of handmatige manifestwijziging nodig.

## Controles werkelijk uitgevoerd

- TypeScript: volledige typecontrole (`tsc --noEmit`) op tijdelijke kopie van bronnen/tests met de nieuwe bestanden: geslaagd.
- Vitest: alle 22 multiplayer-testbestanden, 196 tests geslaagd; zes rider-choice-tests dekken huidige en toekomstige IDs, veilige fallback, URL-validatie en downloadselectie. Nog 3 testbestanden voor sprite-animatie, animatieklok en Vluchten-rendering: 23 tests geslaagd. Totaal 219 tests in 25 bestanden.
- De gewone Vitest CLI-configloader liep lokaal tegen Windows-maptoegang aan. De tests zijn daarna daadwerkelijk uitgevoerd met Vitest's programmatic runner, dezelfde jsdom-setup en versieconstante, in de tijdelijke kopie. Geen wijzigingen in de echte repository.
- SQL: tekstuele vergelijking: beide bijgewerkte SQL-bronbestanden verschillen uitsluitend in het rider-anker; de vier migraties gebruiken dezelfde drie ankers en geverifieerde baselinefingerprint.
- Geen live Supabase-migratie uitgevoerd, geen PostgreSQL-runtime beschikbaar voor lokale SQL-uitvoering. Precheck/verificatie zijn daarom noodzakelijk. Ook de volledige 131-bestanden-testsuite, productiebuild, een echt online duel en fysieke trainer zijn in deze beurt niet getest.
- Geen directe GitHub- of Supabase-wijzigingen uitgevoerd; geen wijzigingen aan gamefysica, scoreformules, beloningen, FTMS of trainerbesturing.
