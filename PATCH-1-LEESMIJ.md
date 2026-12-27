# GTBVI — Patch 1: menu's en visuele standaard

Basis: GTBVI-main (1).zip, packageversie 2.0.0-beta.47. Kopieer de map src uit deze ZIP over src in de repository. Vervang src/app.ts; voeg src/ui/menu-standard.css toe. Geen bestanden verwijderen. Commit beide bestanden en laat de bestaande GitHub Pages-workflow draaien. Geen wijziging aan package.json of package-lock.json nodig.

## Wijzigingen
- Centrale menustijl met bestaande lokale Bungee- en Orbitron-fonts, donkere bediening, vaste titels, formaten, focus en selectiestatus.
- Expliciete import van game-rules.css: ook de spelregelknoppen die rechtstreeks in app.ts worden gemaakt krijgen hun stylesheet.
- Hoofdmenu: uniforme kaartafmetingen, artwork zonder afsnijden, gelijkmatige titels, responsive grid (desktop drie kolommen, telefoon twee, zeer smal een, laag landschap vier).
- Spelkeuze, instellingen, profielen, historie, routekeuze, trainingseditor, spelregels en lobby vóór de wedstrijd: gedeelde bediening en typografie.
- Sprint 8-startpaneel en kluiskeuzeknoppen: alleen knopstijl; de kluisscène blijft intact.
- Modale vensters: knopstijl en leesbare tekst. Native browser-confirmaties zijn niet gewijzigd.

## Grenzen en controle
De enige TypeScript-wijziging is twee CSS-imports. Geen spelmodellen, regels, assets, HUD's, canvas-renderers, audio, Bluetooth, opslag of netwerklogica gewijzigd. Algemene modale stijl is ook zichtbaar tijdens een spel. De eindschermen en actieve multiplayerweergave zijn voor patch 2 gereserveerd. Bestaande CSS blijft aanwezig; de nieuwe laag is bewust beperkt tot menu's om regressies te beperken. Volledige opschoning van oude CSS is niet uitgevoerd.

Chromium-fixtures met bestaande stylesheets en nieuwe CSS gecontroleerd op 360×800, 390×844, 1280×720 en 844×390: instellingen, spelkeuze, hoofdmenu, spelregels en routekeuze. Knopfont Orbitron, geen witte standaardachtergrond en geen horizontaal buiten beeld vallende knoppen in deze fixtures. CSS geparseerd. Dit zijn nagebouwde DOM-fragmenten, geen volledige draaiende app. npm ci --offline kon niet worden voltooid (xmlchars ontbreekt in cache); build, Vitest en echte trainer-/multiplayertest niet uitgevoerd. Controleer na installatie ook profielen, trainingseditor, lobby, Sprint 8-start en kluiskeuze in de werkelijke app. Bij problemen: herstel de oorspronkelijke app.ts en verwijder menu-standard.css.
