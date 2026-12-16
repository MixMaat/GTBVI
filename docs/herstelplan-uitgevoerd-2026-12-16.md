# Herstelronde GTBVI – 16 december 2026

## Uitgevoerd

- Productie-allowlist blijft `ftp-test`, `sprint8` en `vluchten`; Free Ride wordt in de echte applicatie niet geregistreerd en blijft dus uit het hoofdmenu.
- `createApp()` toont expliciet meegegeven modules wel. Daardoor blijven Free Ride en testmodules rechtstreeks testbaar zonder Free Ride in de productie-allowlist op te nemen.
- Free Ride opent rechtstreeks zijn bestaande instellingenscherm; het krijgt geen niet-bestaande solo/multiplayer-keuzestap.
- Spelkaarten tonen titels in hoofdletters, passend bij de menu-interface en de bestaande toegankelijke knopnamen.
- Simulatorbediening is als inklapbare bediening op het startscherm beschikbaar wanneer de simulatoradapter wordt gebruikt. Bij FTMS wordt deze bediening niet getoond.
- Tests voor routekeuze zijn aangepast aan de extra stap `ALLEEN RIJDEN`.
- Tests voor FTP-test en Sprint 8 zijn aangepast aan de extra stap `ALLEEN SPELEN`.
- Tests voor logboek, hartslagband en FTMS-zoekmodus navigeren nu via `INSTELLINGEN`; ritgeschiedenis gebruikt de zichtbare knop `HISTORIE`.
- De PWA-e2e-test is omgezet van de verborgen Free Ride-flow naar de zichtbare Vluchten-flow.
- `public/.nojekyll` is aanwezig.

## Niet uitgevoerd / niet bevestigd

- De volledige Vitest-suite is niet uitgevoerd: de werkomgeving kon de npm-afhankelijkheden niet ophalen (`npm ci` liep vast; offline-cache mist onder meer `xmlchars`).
- Volledige TypeScript-typecontrole is niet uitgevoerd: de globale `tsc` mist de projectafhankelijkheden en typen (`@types/node`, `vite/client`, `vitest/globals`).
- Productiebuild en Playwright-e2e zijn niet uitgevoerd.
- Er is geen fysieke KICKR CORE 2-test uitgevoerd.

## Uitgevoerde beperkte controles

- TypeScript-syntaxis-transpilatie met de aanwezige globale TypeScript-compiler: 127 `.ts`-bestanden gecontroleerd, 0 syntaxisfouten.
- `node --check` op de aangepaste PWA-e2e-test: geslaagd.
- Bestandscontrole: `.github/workflows/pages.yml`, `.gitignore` en `public/.nojekyll` aanwezig.

## Nog nodig

- Voer in GitHub Actions `npm ci`, `npm test`, `npm run typecheck`, `npm run build` en daarna de E2E-test uit in een omgeving met de benodigde browser.
- Lever de nieuwe volledige Actions-uitvoer aan als er nog fouten zijn.
- Voer na een geslaagde build de praktijktest met de KICKR CORE 2 uit.
