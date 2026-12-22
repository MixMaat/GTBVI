# GTBVI 6.14.2 – Politie-AI correctie

## Wijziging

De politie heeft nu een eigen minimumsnelheid, onafhankelijk van de actuele snelheid van de vluchter. Daardoor blijft de achtervolging actief wanneer de speler stopt met trappen. De minimumsnelheid loopt op met het aantal sterren.

Instelwaarden in `src/games/vluchten/config.ts`:
- `policeBaseSpeedKmh`: minimumsnelheid bij één ster (18 km/u).
- `policeStarSpeedBonusKmh`: extra minimumsnelheid per extra ster (1,5 km/u).

De bestaande relatieve snelheidscomponent, moeilijkheidscorrectie, sirene- en rookbom-effecten blijven behouden. De daadwerkelijke politievoorsprong wordt nog steeds berekend uit het snelheidsverschil.

## Gewijzigde bestanden

- `src/games/vluchten/config.ts`
- `src/games/vluchten/model.ts`
- `tests/vluchten/model.test.ts`
- `docs/vluchten-6.14.2-politie-ai.md`

## Tests

Twee tests toegevoegd:
1. Politie blijft naderen wanneer de vluchter niet trapt.
2. De minimumsnelheid neemt toe bij meer sterren.

De tests moeten door de GitHub Actions-workflow worden uitgevoerd. Ze zijn in deze werkomgeving niet lokaal uitgevoerd.
