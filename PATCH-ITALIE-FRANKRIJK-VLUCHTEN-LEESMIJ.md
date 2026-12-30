# GTBVI - Italie, Frankrijk en Vluchten

Cumulatieve overschrijfpatch op GTBVI-main (beta.58), inclusief de voorafgaande grafische/dialogen-update met DSI en Bearcat. Pak uit in de repositoryhoofdmap; behoud de mappenstructuur. Geen nieuwe dependencies of backendmigraties.

- Vluchten: speler en politie naar rechts, decor en weg naar links, zowel solo als multiplayer. Het bestaande burgerverkeer in solo rijdt tegemoetkomend naar links. Politie blijft achter de speler; Bearcat op de voorgrond. FTP gebruikt de eigen verkeers- en decorweergave.
- Warming-up van 30 seconden valt buiten de gekozen ontsnappingsduur. Compacte overlay telt af en laat daarna resterende tijd zien. Na ontsnapping stopt de speler met trappen en rijdt de politie weg. Sirenecycli varieren in snelheid.
- Italie en Frankrijk in alle rijdende spellen; Colosseum en Roubaix als extra Sprint 8-arena's. Nationale publiekslagen in Sprint 8. Nieuwe statische trainingskamers; editor, previews, Playbook en Reviewstudio bijgewerkt. Sprint 8 blijft naar links gericht.
- Vooraf ingestelde fietsers hebben een hoofdletter; persoonlijke gebruikersnamen blijven intact.
- Multiplayer: visuele richting, timer en ontsnappingspresentatie aangepast; geen wijziging aan backend of spelregels. Geen nieuw online burgerverkeer toegevoegd.

Controle: strikte TypeScript-broncontrole uitgevoerd met globale TypeScript en tijdelijke Vite-typedeclaraties. Gerichte regressietests toegevoegd en bestaande verwachtingen bijgewerkt. Een lokale rooktest met getranspileerde broncode en gesimuleerde canvas-/beeldobjecten is geslaagd: 24 decor/richting-combinaties, 6 spelmenu-selecties, route/training-import, 30 s warming-up, timer, politiepositie en ontsnappingsanimatie. Volledige Vitest-suite, Vite-productiebuild, live browser, multiplayerverbinding en fysieke trainer niet uitgevoerd. Laat GitHub Actions de volledige suite draaien voordat je publiceert.

## Aanvullende richtingscorrectie
Deze correctiepatch wordt NA de cumulatieve Italie/Frankrijk/Vluchten-patch uitgepakt in de repositoryhoofdmap. Dezelfde positieve reisafstand wordt gebruikt in de solo- en multiplayerweergave. Ook de tijdelijke canvasweg, skyline en winkelintro schuiven naar links. Sprint 8 blijft naar links fietsen met het decor naar rechts. Geen wijzigingen aan verkeer, politieposities, sprites, speelduur, multiplayerregels of assets.

Controle: strikte TypeScript-broncontrole geslaagd. Gerichte rooktest met gesimuleerde canvas-/beeldobjecten: alle acht Vluchten-omgevingen in beide tekenpaden, fallbackweg, skyline en winkelintro geslaagd. Multiplayer-aanroep gecontroleerd in de broncode, geen live online wedstrijd of browsertest uitgevoerd. Volledige Vitest-suite en productiebuild via GitHub Actions.

### Aanvullende verkeerscorrectie
Pak deze kleine patch uit na de richtingscorrectie. Alleen de schermpositie en orientatie van het burgerverkeer in de gedeelde Vluchten/FTP-renderer zijn gecorrigeerd; FTP was al linksgericht en blijft ongewijzigd. De autos komen rechts in beeld en verdwijnen links, met dezelfde weghelft, snelheid, wielanimatie en onderlinge afstand. Multiplayer Vluchten bevat nog geen burgerverkeer. Playbook, Reviewstudio en regressietests zijn bijgewerkt.
