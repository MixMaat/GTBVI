# GTBVI – tekstcorrectie Vluchten

## Bestanden
- `src/games/vluchten/model.ts` – vervangen.
- `docs/vluchten-6.14.2e-teksten.md` – toevoegen of bestaand document vervangen.

## Wijzigingen
- Verhaal- en startmeldingen afgestemd op de door Harold aangeleverde tekstinventaris.
- Eenheid 12 gecorrigeerd naar Eenheid 912.
- Politiebericht bij naderende politie aangepast naar de exacte formulering.
- Helikoptermelding en begeleiderstekst voorzien van de gewenste uitroeptekens.
- Onderscheppingsmelding aangepast naar `JE BENT AANGEHOUDEN`.
- Ontsnappingsmelding aangepast naar `DE ACHTERVOLGING IS VOORBIJ`.
- Tekstdocument bijgewerkt met de volledige aangeleverde inventaris.

## Installatie
Vervang het bestand in de aangegeven map en commit naar `main`. GitHub Actions voert daarna automatisch tests, typecheck en build uit.

## Teststatus
De patch is inhoudelijk aangepast en gecontroleerd op de opgegeven tekstwaarden. De automatische tests, typecheck en productiebuild zijn nog niet uitgevoerd; laat GitHub Actions deze controles uitvoeren.
- `src/games/vluchten/render.ts` – vervangen (typografie/spatiëring van de overvalkopregel exact gemaakt).
