# GTBVI patch 6.14.2e – correctie sirenetest

## Aanleiding

De GitHub-test `tests/audio/police-siren.test.ts` faalde op de controle van de Vluchten-sirene. De test verwachtte nog de oudere formule `.01 + .16 * s^1.5`, terwijl de actuele audio-engine bewust de versterkte Vluchten-formule `.035 + .22 * s^1.35` gebruikt.

## Wijzigingen

- De testverwachting is bijgewerkt naar de actuele chase-gainformule.
- De documentatiecommentaar bij `AudioEngine.frame()` is gelijkgetrokken met de implementatie.
- De prioriteitsvolgorde blijft ongewijzigd: Vluchten (`chase`) vóór Free Ride (`police`) vóór ambient.
- De audio-engine-berekening zelf is niet gewijzigd.

## Installatie

Vervang in de repository:

- `src/services/audio/engine.ts`
- `tests/audio/police-siren.test.ts`

Commit beide bestanden naar `main`. GitHub Actions voert de volledige testsuite, typecheck en build uit.

## Teststatus

De patch is gebaseerd op de aangeleverde actuele repository. Lokale npm-installatie liep vast op een time-out; Vitest, typecheck en build zijn daarom niet lokaal uitgevoerd. Laat GitHub Actions de wijziging valideren.
