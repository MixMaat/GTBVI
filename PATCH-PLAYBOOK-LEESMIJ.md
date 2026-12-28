# GTBVI – Playbook en volledige startmenu-iconen

Vervolg op Mixmaat/Dialogen en Mixmaat-Contractfix. Pak de ZIP uit in de hoofdmap van de repository en overschrijf de bestaande bestanden. De eerdere contractfix moet al aanwezig zijn; deze patch wijzigt geen spelbestanden.

- MixMaat: titel boven de ondertitel `Ontdek meer spellen`; externe link blijft in een nieuw tabblad.
- Playbook: nieuwe tegel met het aangeleverde WEBP-icoon, ondertitel `Ontdek alles van het spel`, en link naar `playbook/index.html` onder het ingestelde Vite-basispad.
- Het interactieve boek wordt als `public/playbook/index.html` automatisch meegekopieerd naar de productie-uitvoer. De link Terug werkt relatief, zowel met `/GTBVI/` als bij een root-installatie. De trainerstand (simulator/ftms) wordt meegegeven. De app wordt opnieuw geladen; de daadwerkelijke Bluetooth-verbinding kan opnieuw nodig zijn. De HTML is ook zelfstandig te openen; bij een lokaal bestand leidt Terug naar de gepubliceerde game. De bestaande PDF is ongewijzigd.
- Alle 16 productie-startmenu-iconen gebruiken een vierkant kader met `object-fit:contain`, zonder afsnijden of vervormen. Maximaal 150 px desktop/tablet, 124 px op smalle schermen, 96 px op lage landscape-schermen. Drie Studio-tegels naast elkaar op brede schermen, twee plus een gecentreerde derde op smalle schermen.
- Geen wijziging van spelbalans, weerstandssturing, profielopslag of Supabase. Geen nieuwe dependencies. Bestaande service worker ongewijzigd: het boek moet online geladen worden voordat offline caching mogelijk is; offline navigatie niet geverifieerd.

## Controle

- Strikte broncode-typecheck met globale TypeScript en tijdelijke Vite-typedeclaraties: geslaagd.
- Chromium met lokaal getranspileerde app en originele menu-afbeeldingen: alle 16 iconen binnen hun tegel/kader bij 1440×900, 768×1024, 390×844, 320×568 en 844×390; de URL-doelen van MixMaat en Playbook zijn gecontroleerd met gesimuleerde navigatie. Playbook zoek/reset en teruglink met FTMS-parameter getest op desktop/mobiel.
- Twee Vitest-tests toegevoegd. `npm test` lokaal geprobeerd maar Vitest is niet geïnstalleerd; volledige tests en productiebuild moeten nog in GitHub Actions plaatsvinden.
- Werkelijke navigatie via HTTP werd geblokkeerd door de testomgeving. Geen online publicatie, PWA- of fysieke trainertest uitgevoerd.
