# Herstelnotities GTBVI – 16 december 2026

## Aangepast
- De zichtbare spellenlijst bevat FTP-test, Sprint 8 en Vluchten.
- Free Ride blijft als broncode beschikbaar, maar is niet langer zichtbaar in het hoofdmenu.
- De hoofdmenucontainer heeft ook de bestaande selector `game-list` voor compatibiliteit met UI-automatisering.
- De profielbalk heeft de compatibiliteitsklasse `profile`.
- Ondertitels van spelkaarten worden via CSS weergegeven; de knoptekst blijft beperkt tot de spelnaam.
- De registry-tests zijn bijgewerkt voor de huidige zichtbare spellen en gebruiken de echte Vluchten-module.
- `public/.nojekyll` is toegevoegd voor GitHub Pages.

## Validatiebeperking
De afhankelijkheden konden in de uitvoeromgeving niet opnieuw worden geïnstalleerd: npm meldde dat het pakket `xmlchars@2.2.0` niet in de lokale cache aanwezig was en de online installatie liep vast. Daardoor konden Vitest, de volledige TypeScript-controle en de productiebuild hier niet betrouwbaar worden uitgevoerd.

De bestaande UI-tests bevatten bovendien nog aannames over de oude navigatie (direct starten vanuit de spelknop en Free Ride als zichtbare kaart). Deze tests moeten nog worden aangepast aan de nieuwe flow: spelkaart -> speelwijze -> startscherm. Er wordt niet beweerd dat de volledige testsuite al groen is.
