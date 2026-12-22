# GTBVI patch 6.14.2 - Vluchten

## Doel
Herstellen van een meer dynamische politieachtervolging en duidelijkere audiovisuele feedback.

## Gewijzigde bestanden
- `src/games/vluchten/model.ts`
- `src/games/vluchten/render.ts`
- `tests/vluchten/model.test.ts`

## Wijzigingen
- Politie rijdt nu relatief ten opzichte van de actuele snelheid van de vluchter, met een verschil dat afhankelijk is van FTP-relatief vermogen, aantal sterren en moeilijkheid. Dit vervangt de eerdere vaste politie-snelheidsratio die bij veel instellingen een voortdurend groeiende voorsprong veroorzaakte.
- Politie-energie start weer op 100%, zoals in de oudere Vluchten-modelbestanden in de aangeleverde repository. Daarna wordt deze geleidelijk aangevuld.
- Politie gebruikt sirene en wegversperring op voorspelbare tijdstippen, met status- en chatmeldingen. Dit voorkomt dat de sirene pas na een zeer lange oplaadtijd beschikbaar komt.
- De voorsprong wordt aan beide grenzen begrensd en blijft bepalend voor de nabijheidsintensiteit.
- De algemene achtervolgingsmelding is aangepast zodat deze niet beweert dat de politie dichterbij komt als de voorsprong juist groeit.
- Politielichten pulseren sneller en worden visueel sterker naarmate de achtervolgingsintensiteit toeneemt.
- Tests toegevoegd voor relatieve voorsprong, politiehulpmiddelen en sterrenopbouw.

## Bewust niet gewijzigd
- De warming-upduur en sterrentijd (75 seconden per ster met inspannings- en moeilijkheidsfactor) zijn behouden.
- De maximale weergegeven voorsprong van 140 meter is behouden.
- De speler-power-ups, trainerbesturing, resultaatopslag en singleplayerstructuur zijn niet herontworpen.
- De vluchter-sprite/frames zijn niet gewijzigd: de huidige renderer gebruikt de bestaande sprite-interface; een framevolgorde aanpassen zonder de sprite-animatieregistratie te controleren zou een ongefundeerde wijziging zijn.

## Installatie
Pak de ZIP uit in de repository-root en voeg de drie bestanden samen/vervang ze op dezelfde paden. Commit naar `main`.

## Validatie
De testgevallen zijn toegevoegd maar konden in de uitvoeromgeving niet worden uitgevoerd: `npm ci` liep vast op de time-out en de lokale Vitest/TypeScript-afhankelijkheden waren niet beschikbaar. Voer lokaal uit:

```bash
npm ci
npm run typecheck
npx vitest run tests/vluchten/model.test.ts tests/vluchten/render.test.ts
npm run build
```

Live gedrag, geluidsvolume op apparaten, trainerweerstand en de visuele animatie zijn niet praktijktest.
