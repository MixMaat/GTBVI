# GTBVI - Philips Stadion als extra omgeving (2.0.0-beta.51)

Deze cumulatieve ZIP vervangt beta.50 volledig en kan rechtstreeks over de aangeleverde beta.49-repository (GTBVI-main (2).zip) of een al geïnstalleerde beta.50 worden uitgepakt. De eerdere Eindhoven/PSV-assets zitten al in beta.49. Pak uit in de repositoryhoofdmap met package.json, src/ en docs/; overschrijf bestaande bestanden. Commit en push naar main. Geen aparte beta.50-installatie, Supabase-migratie, dependency- of workflowwijziging nodig.

## Omgevingen en beweging
- Sprint 8 solo en online, Eigen Route en FTP: vijf tegels (Vice City, Ocean Drive, Suburbia, Eindhoven, Philips Stadion). Eindhoven en stadion zijn zelfstandig selecteerbaar. Bestaande opgeslagen IDs blijven geldig; wie in beta.50 het stadion heeft opgeslagen, houdt dat stadion als keuze.
- Sprint 8 Eindhoven heeft de bestaande stadsrender met PSV-publiek en een eigen 16:9-preview uit de werkelijke renderer. Eigen Route, FTP en Vluchten behouden de oorspronkelijke Eindhoven-stadspreview.
- Het stadion gebruikt vijf nieuwe WebP-lagen plus de bestaande Eindhoven-lucht en de drie bestaande PSV-publieksstrips. Alle drie spellen gebruiken hetzelfde gras, dezelfde tribunes, supporters en stadionpreview. Parallaxfactoren: lucht 0, dak 0.14, ondertribunes 0.32, grasrand/publiek 0.78, speelveld 1.0.
- Sprint 8 en FTP: rijder naar links, achtergrond naar rechts. Eigen Route: rijder naar rechts, achtergrond naar links. Online Sprint 8 corrigeert de oude omgekeerde achtergrondrichting voor alle omgevingen. Bestaande start/finishoverlays, FTP-politie- en verkeerssprites, routehellingen, trainerbesturing, spelregels en beloningen zijn ongewijzigd.
- Vluchten (4), Speed (3), Achtervolging (3) en de afzonderlijke indoor trainingskiezer (5, inclusief stadionuitzicht) houden hun bestaande aanbod. Reviewstudio 6AB bijgewerkt zonder bestaande import/export te veranderen.

## Controles
- De broncode en alle tests met omgevings-ID's, tegels of omgevingsaantallen zijn nagekeken. Regressietests controleren de exacte lijsten, previewbestanden, onafhankelijke voorkeuren, tekenrichting en PSV-publiek. De route-, Sprint 8- en FTP-app-tests verwachten vijf tegels. Aantal standaardroutes (vier) en aantal indoor trainingslocaties (vijf) blijven onveranderd.
- 24 gerichte canvasrenders met echte gedecodeerde WebP's: Sprint 8-stadion, FTP-stadion, Eigen Route in twee canvasformaten (elk vijf afstanden) en Sprint 8 Eindhoven (vier afstanden). Controle op richting van veld, dak, tribune, grasrand en publiek, plus visuele controle van de compositie. De picker is met een DOM-stub gecontroleerd op drie sets van vijf tegels, werkelijke previewbestanden, selectiestatus en onafhankelijke keuzes. Gerichte strikte TypeScript-controle van de acht aangepaste bronmodules geslaagd.
- Volledige Vitest-suite, volledige typecheck en productiebuild niet lokaal uitgevoerd; GitHub Actions voert deze uit. Geen volledige browser-UI-test, live multiplayer-test of fysieke smarttrainertest uitgevoerd in deze fase.

## Praktijktest na publicatie
1. Sprint 8: controleer vijf tegels, speel Eindhoven en het Philips Stadion solo; controleer PSV-publiek, weg versus gras en tekenrichting. Herhaal online op twee apparaten.
2. Eigen Route: selecteer het stadion, controleer rechtsrijdende wielrenner, naar links bewegende achtergrond en ongewijzigde routehelling in portrait en landscape.
3. FTP: selecteer het stadion; controleer linksrijdende wielrenner, naar rechts bewegende achtergrond en ongewijzigde politieachtervolging en testfasen. Stop bij je fysieke grens.
4. Open Vluchten, Speed, Achtervolging en trainingen: de eerdere omgevingskeuzes moeten intact zijn.
