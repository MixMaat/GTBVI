# GTBVI 6.14.2 – Politiefeedback en contextmeldingen

## Wijzigingen

- Contextmeldingen voor de achtervolging worden gekozen op basis van de actuele voorsprong, inzet en snelheid/cadans.
- De sirene-intensiteit weegt nabijheid van de politie en het aantal sterren zwaarder mee; een actieve sirene versterkt tijdelijk het signaal.
- Politielichten wisselen sneller en met meer lichtspreiding bij een hogere achtervolgingsintensiteit.
- De helikopterzoeklichtbundel wordt zichtbaarder bij een hogere achtervolgingsintensiteit.
- De bestaande spelregels, trainerbesturing, afstandsberekening en sterrentiming zijn niet gewijzigd.

## Bestanden

- Vervang `src/games/vluchten/model.ts`.
- Vervang `src/games/vluchten/render.ts`.
- Vervang `tests/vluchten/model.test.ts`.
- Vervang `tests/vluchten/render.test.ts`.
- Voeg dit document toe.

## Automatische controles

GitHub Actions voert bij commit de volledige testsuite, TypeScript-controle en productiebuild uit. Deze patch is in de werkomgeving niet lokaal uitgevoerd; de GitHub Actions-run is leidend.

## Nog praktisch te beoordelen

- Of sirenevolume op de fietsspeaker prettig oploopt zonder te overheersen.
- Of de rode/blauwe lichtflitsen op telefoon en laptop voldoende zichtbaar zijn.
- Of meldingen qua timing en toon passen bij de gewenste spelbeleving.
