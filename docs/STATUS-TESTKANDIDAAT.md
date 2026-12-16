# GTBVI testkandidaat - status 16 december 2026

## In deze versie
- Wanted Ride-geïnspireerde startpagina en hoofdmenu.
- Spelkeuzescherm met solo/multiplayer-keuze (multiplayer is nog niet operationeel).
- Vluchten-module in `src/games/vluchten/`.
- Free Ride blijft in de broncode, maar wordt niet in het hoofdmenu getoond.
- `public/.nojekyll` is aanwezig.
- Bestaande GitHub Pages-workflow en `.gitignore` zijn behouden.

## Validatiestatus
Deze ZIP is samengesteld uit de laatst aangeleverde GitHub-main broncode plus de herstelwijzigingen in de werkmap.

De volledige npm-testset, TypeScript-controle en productiebuild konden in de huidige uitvoeromgeving niet worden uitgevoerd: de npm-afhankelijkheden konden niet worden opgehaald en de aanwezige `node_modules`-map bevatte geen uitvoerbare pakketten. Er wordt daarom nadrukkelijk geen claim gedaan dat de volledige testset slaagt.

Voer na upload naar GitHub de bestaande Actions-workflow uit. Bij fouten moeten de nieuwe Actions-logs worden gebruikt om gericht verder te herstellen.
