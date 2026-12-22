# GTBVI 6.14.2e – sirenetestcorrectie v3

## Aanleiding

De actuele `AudioEngine.frame()` geeft bij `chase > 0` voorrang aan de Vluchten-sirene en berekent de gain met:

`0.035 + 0.22 * Math.pow(sI, 1.35)`

De test controleerde nog de oude formule `0.01 + 0.16 * Math.pow(sI, 1.5)`. Daardoor bleef dezelfde assertion falen.

## Wijziging

Alleen de verwachting in `tests/audio/police-siren.test.ts` is bijgewerkt naar de actuele chase-formule. De audio-engine, Free Ride-formule en prioriteitsvolgorde zijn niet gewijzigd.

## Installatie

Vervang `tests/audio/police-siren.test.ts` en commit naar `main`. GitHub Actions voert daarna de volledige testsuite, typecheck en build uit.
