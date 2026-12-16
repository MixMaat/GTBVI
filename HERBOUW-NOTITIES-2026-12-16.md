# GTBVI - herbouw Wanted Ride-vormgeving

## Uitgangspunt
Deze versie gebruikt de huidige modulaire GTBVI-code als basis en brengt de visuele stijl van de oorspronkelijke Wanted Ride-versie terug. De spelregels en opslagstructuur zijn niet opnieuw ontworpen.

## Gewijzigd
- `src/ui/v1-stijl.css`: herstelde gecombineerde CSS-selectors en samenhangende Wanted Ride-vormgeving voor hoofdmenu, spelkeuze, profiel, instellingen, resultaat, historie, Vluchten, Sprint 8, Eigen Route en FTP-test.
- `src/games/vluchten/render.ts`: grotere 720x440-neonstad/wegscène met fietser, politie-eenheden, zwaailichten, wegversperring, rook, voorsprong en energiemeter.
- `src/ui/sprint8-view.ts`: gebruikt de oorspronkelijke Sprint 8-afbeelding uit `src/assets/wantedride/sprint8.jpg` in plaats van een ingebedde alternatieve afbeelding.
- `src/app.ts`: controleert voor ieder spel dat trainerbesturing vereist of een echte FTMS-trainer verbonden is. Bij ontbrekende verbinding verschijnt een duidelijke melding en start de sessie niet.
- `public/.nojekyll`: toegevoegd voor GitHub Pages.

## Behouden
- Oorspronkelijke Wanted Ride-afbeeldingen in `src/assets/wantedride/`.
- Bestaande Bungee- en Orbitron-lettertypen in `src/ui/fonts/`.
- Bestaande spelmodellen, trainingsberekeningen, opslag, DeviceManager en audio-engine.
- Bestaande spelmodules en tests.

## Validatie
- TypeScript-syntaxiscontrole op gewijzigde TypeScript-bestanden: geslaagd.
- CSS-haakjes-/blokcontrole: geslaagd.
- ZIP-inhoud en projectstructuur: gecontroleerd.
- Volledige `npm test`, `npm run typecheck` en `npm run build`: niet uitgevoerd; `npm ci` kon in de uitvoeromgeving niet worden voltooid en de lokale Vitest/Vite-afhankelijkheden ontbreken.
- Fysieke KICKR CORE 2-test: niet uitgevoerd.
