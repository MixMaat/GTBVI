# GTBVI patch 6.14.2d – Winkelintro, politieopstelling en achtervolgingsfeedback

## Wijzigingen
- De winkelintroductie wordt daadwerkelijk vanuit de Vluchten-renderer getekend tijdens de eerste zes seconden van de spelsessie: 2,5 seconden volledig zichtbaar, daarna schuift de volledige compositie in 3,5 seconden naar links.
- De aangeleverde winkelier-afbeelding wordt horizontaal gespiegeld zodat hij naar links, in de vluchtrichting, wijst.
- Winkel, vier omstanders en buit zijn afzonderlijke sprites onder `src/assets/scenery/`.
- Politie-inzet volgt de afgesproken aantallen per sterrenniveau: 1/2 politiefietsers; vanaf 3 sterren een auto; vanaf 4 twee auto's; vanaf 5 de helikopter; bij 6 drie auto's. De derde auto sluit voor de fietsers aan.
- Politievoertuigen staan op de onderste weghelft, mogen compact/overlappend staan en worden op hoogte in dieptevolgorde getekend. De helikopter staat hoger.
- Zes sterren worden rechtsboven getekend; verdiende sterren kleuren van links naar rechts rood.
- De werkelijke voorsprong wordt niet meer afgekapt op 140 m. `maxGapM` blijft alleen een schaalreferentie voor de nabijheidsmeter.
- De sirene-audio-intensiteit krijgt een minimale waarde tijdens een actieve achtervolging, zodat de sirene niet vrijwel onhoorbaar blijft wanneer de politie nog verder weg is.
- Rood/blauwe schermrandflitsen zijn sterker zichtbaar.

## Bestanden
- Vervangen: `src/ui/sprites.ts`
- Vervangen: `src/games/vluchten/render.ts`
- Vervangen: `src/games/vluchten/model.ts`
- Vervangen: `src/games/vluchten/config.ts`
- Vervangen: `src/games/vluchten/game.ts`
- Vervangen: `src/app.ts`
- Vervangen: `tests/vluchten/model.test.ts`
- Vervangen: `tests/vluchten/render.test.ts`
- Nieuw: zes afbeeldingen in `src/assets/scenery/`

## Installatie
Pak de ZIP uit in de repository-root en behoud de mappenstructuur. Commit de wijzigingen naar `main`. GitHub Actions voert de volledige testsuite, typecheck en productiebuild uit voordat Pages wordt gepubliceerd.

## Teststatus
De patch is statisch gecontroleerd en bevat nieuwe tests voor de openingsscène, de politieopstelling bij zes sterren en voorsprong boven 140 m. De tests, TypeScript-controle en productiebuild zijn in deze werkomgeving niet uitgevoerd; laat de ingestelde GitHub Actions-workflow dit valideren.

## Opmerkingen
De intro loopt in de eerste zes seconden van de actieve spelmodule; dit is na de externe startcountdown. De normale spelwereld blijft tijdens de intro onder de compositie aanwezig. Sprint 8 is niet gewijzigd.
