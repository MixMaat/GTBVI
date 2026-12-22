# GTBVI patch 6.14.2 – correctie voorsprong

## Aanleiding
De actuele code begrensde `gapM` zelf op `VLUCHTEN_CONFIG.maxGapM` (140 m). Daardoor bleef de werkelijke voorsprong in de spelstatus en HUD exact op 140 m staan als de speler sneller bleef dan de politie.

## Wijziging
- `gapM` bewaart voortaan de werkelijke berekende voorsprong en wordt alleen aan de onderzijde begrensd op `minGapM`.
- `maxGapM` blijft de normalisatieafstand voor `policeNear` en daarmee de nabijheidsfeedback. Boven 140 m is de politie-nabijheidsfactor dus 0; de afstand zelf kan verder oplopen.
- Sterrenopbouw is bewust niet gewijzigd: de bestaande tijd-/inspanning-/moeilijkheidsformule blijft leidend.

## Gewijzigde bestanden
- `src/games/vluchten/model.ts`
- `tests/vluchten/model.test.ts`
- `docs/vluchten-6.14.2-correctie.md` (nieuw)

## Tests toegevoegd
- Werkelijke voorsprong loopt door boven 140 m; nabijheidsfactor blijft begrensd op 0.
- Bij 75% FTP wordt na 75 seconden achtervolging één ster toegevoegd volgens de bestaande configuratie.

## Validatie
- Broncode en testgevallen statisch gecontroleerd.
- `npm ci --ignore-scripts --no-audit --no-fund` liep in de werkomgeving tegen een time-out aan.
- Vitest, TypeScript en productiebuild zijn daarom niet lokaal uitgevoerd.
- Deze controles worden na upload automatisch door de GitHub Actions-workflow uitgevoerd.
- Simulator- en geluidsgedrag zijn niet praktijktest.

## Installatie
Pak de ZIP uit in de repository-root en vervang de bestanden op dezelfde paden. Commit naar `main`. Controleer daarna de volledige GitHub Actions-run.
