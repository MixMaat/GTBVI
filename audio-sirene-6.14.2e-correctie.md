# GTBVI 6.14.2e – correctie sirenetest

## Aanleiding

De GitHub-test verwachtte nog de oude chase-gainformule (`0.01 + 0.16 * s^1.5`).
De actuele audio-engine gebruikt bewust de versterkte Vluchten-formule:

`0.035 + 0.22 * s^1.35`

Bij `chase = 0.8` levert deze formule circa `0.1977774` op. De Free Ride-prioriteit en de engine-implementatie zijn niet gewijzigd.

## Wijziging

Alleen `tests/audio/police-siren.test.ts` is aangepast: de chase-prioriteitstest verwacht nu de actuele Vluchten-formule. De Free Ride-testverwachtingen blijven ongewijzigd.

## Installatie

Vervang `tests/audio/police-siren.test.ts` in de repository door het bestand uit deze patch en commit naar `main`.

GitHub Actions voert de volledige testsuite, typecheck en build uit. Deze patch is niet lokaal uitgevoerd; de GitHub-run is de validatie.
