# GTBVI — grafische en dialoogupdate
30 december 2026 · Basis: aangeleverde GTBVI-main.zip (packageversie 2.0.0-beta.58)

## Installatie
1. Maak voor de zekerheid een back-up of commit van de huidige repository.
2. Pak deze ZIP rechtstreeks uit in de hoofdmap van GTBVI (de map met package.json, src en public). Sta overschrijven van bestaande bestanden toe. Er is geen extra GTBVI-main-map in de ZIP.
3. Commit de gewijzigde/nieuwe bestanden en push naar GitHub. Laat de bestaande Actions-workflow de contracttests, TypeScript, Vitest en productiebuild uitvoeren.
4. Open na een geslaagde deployment de game; ververs zo nodig de pagina. Controleer de nieuwe sprites bij solo Vluchten en de verkeerlaag bij Speed/Achtervolging. Het Playbook wordt via Mixmaat Studio geopend.
5. Open `docs/review/GTBVI-Reviewstudio-Multiplayer.html` lokaal in de browser voor de bijgewerkte Reviewstudio. Exporteer eerst eventuele bestaande reviewgegevens; de JSON-schema's en stabiele dialoog-ID's blijven behouden. De nieuwe rijen worden toegevoegd bij het laden/importeren. De oude, vervangen rijen zijn historisch gemarkeerd.

## Veranderingen
- Beide aangeleverde spritepatches zijn gecombineerd: 12 bestaande trapanimaties vervangen en 7 nieuwe DSI-/Bearcat-assets opgenomen. Alle trapanimaties gebruiken de bestaande 4×2-sheets van 384×384 per frame en de bestaande cadansklok. De PSV-wielrenster heeft geen vervangende sheet in de aangeleverde patches en behoudt haar eerdere animatie.
- Solo Vluchten: ster 1 Unit 6-7 (normale fiets), ster 2 DS Fiets (zwarte DSI-fiets), ster 3 Unit 911, ster 4 Unit 112, ster 5 HELL-01, ster 6 Bearcat. Bearcat heeft aparte draaiende wielen, een op de carrosserie uitgelijnde blauwe lichtlaag en dezelfde horizontale/verticale visuele beweging en voorgrondpositie als de derde auto die hij vervangt. De twee gewone auto's blijven dezelfde bestaande sprite gebruiken. Bij het gedeelde FTP-eindbeeld blijven de oude politievoertuigen behouden.
- Radio in solo Vluchten: de actieve eenheden spreken met hun eigen stijl; berichten reageren op afstand, afstandstrend, stijgend/dalend gefilterd vermogen, cadansverandering, lage/hoge waarden en power-ups. Stergebeurtenissen krijgen voorrang, reguliere berichten worden gedoseerd (10 s tussen gewone berichten; hoog-prioriteitsspelgebeurtenissen kunnen eerder verschijnen).
- Speed en Achtervolging: cosmetisch tegemoetkomend burgerverkeer op de verre rijstrook, gespiegeld t.o.v. Vluchten. Op de grasvelden van Philips Stadion en AZ Stadion geen burgerverkeer. Extra vermogens-/cadansdialogen zonder wijziging van de spelbalans.
- Playbook: 28 pagina's (was 24), 6 politiedossiers met bestaande asset-previews, twee extra interactieve rekenmodules, actualisering aantal locaties en tekst van FTP-ramp (de geïmplementeerde 800 W-grens en criteria voor laag vermogen/cadans). Bestaande spelregels voor scores, vermogensdoelen, sterren en power-ups niet aangepast. In-game spelregelteksten en Reviewstudio ook bijgewerkt.
- Reviewstudio: 90 nieuwe dialoogrecords, fictieve achtergronden en radiostijlen van de zes eenheden, bijgewerkte actuele regels en teststatus; bestaande multiplayerplan/audit behouden. Geen backend- of multiplayerlogica gewijzigd. Gedeelde vervangen fietsersprites zijn uiteraard ook elders zichtbaar.

## Validatie
- Gecontroleerd: de aangeleverde spriteformaten; Bearcat-wielcentra (344/1198, 671) uit de alpha-maskers van de aangeleverde voertuigassets.
- Strikte TypeScript-broncontrole geslaagd met globale tsc en tijdelijke Vite-typedeclaraties (geen tijdelijke bestanden in deze ZIP).
- Gerichte Node-smoketests geslaagd: juiste sprites per ster, Bearcat voorgrond/diepte/spiegeling/lichtfase, verkeersrichting/verre rijstrook, alleen actieve eenheden op radio, prioriteit bij sterwijziging, vermogen- en cadanstrend, politie-emoji. Simulatiecijfers voor een rit met wisselend vermogen/cadans vergeleken met main en ongewijzigd.
- Chromium met geladen HTML: 6 unit-previews, zoekfunctie, nieuwe berekeningen, mobiele breedte, Reviewstudio-tabbladen en 90 nieuwe dialoogrecords gecontroleerd. De omgeving blokkeert echte URL-navigatie; voor deze test is de HTML rechtstreeks geladen met gesimuleerde Playbook-basis-URL. 
- De volledige Vitest-suite en productiebuild zijn niet lokaal uitgevoerd (npm-ontwikkelafhankelijkheden ontbreken). Nieuwe gerichte Vitest-tests meegeleverd en oude spriteverwachtingen geactualiseerd. Live gamebeeld, fysieke trainer, echte deployment en cache/offlinegedrag zijn nog niet getest.

## Praktijkcontrole na deployment
- Vluchten: test ster 1, 2, 3, 4, 5 en 6; controleer beeldpositie, draairichting, trappen, zwaailichten, bevriezen bij BUSTED en vertrek bij ESCAPED. Gebruik een simulator of een passende testinstelling; forceer geen zware inspanning om een ster te bereiken.
- Speed/Achtervolging: tegenliggers bewegen naar links en blijven achter de spelers. Controleer ook Holland/Alkmaar en de stadionuitzondering.
- Playbook: zoek op DS Fiets / Bearcat, gebruik de nieuwe rekenmodules en controleer Terug naar game.
- Reviewstudio: filter op Vluchten en nieuwe unitnamen, controleer de nieuw toegevoegde regels en exporteer de review.
