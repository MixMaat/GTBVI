# GTBVI patch 6.14.2e – Vluchten presentatie, politie en Busted

## Bestanden vervangen
- src/games/vluchten/model.ts
- src/games/vluchten/render.ts
- src/games/vluchten/game.ts
- src/app.ts
- src/services/audio/engine.ts
- src/ui/v1-stijl.css
- tests/vluchten/model.test.ts
- tests/vluchten/render.test.ts

## Nieuw bestand
- docs/vluchten-6.14.2e-teksten.md

Alle bestanden moeten op exact dezelfde paden in de repository terechtkomen. Commit daarna naar `main`. GitHub Actions voert de volledige testsuite, typecheck en productiebuild uit.

## Belangrijkste wijzigingen
- Winkel en omstanders kleiner, boven de weg en naar rechts uit beeld schuivend.
- Voorsprong-HUD krijgt groen/rood/geel op basis van de trend.
- Politievoertuigen krijgen subtiele onafhankelijke beweging; autozwaailichten staan boven op de carrosserie en politiefietsers krijgen zichtbare lampjes.
- Helikopter en zoeklicht hoger/duidelijker gepositioneerd.
- Sterkere rood/blauwe schermrandflitsen en sterker chase-sirenesignaal.
- Bij BUSTED stopt de simulatie-update; de speler moet zelf BEKIJK RESULTAAT kiezen voordat de rit wordt afgerond.
- Canvas wordt bij BUSTED grijs weergegeven.

## Teststatus
De patch is statisch samengesteld. `npm run typecheck`, Vitest en de productiebuild zijn in deze omgeving niet uitgevoerd omdat `node_modules` ontbreekt. Laat GitHub Actions deze controles uitvoeren.
