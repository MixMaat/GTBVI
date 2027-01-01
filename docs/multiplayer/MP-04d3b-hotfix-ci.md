# MP-04d3b - CI-hotfix

## Aanleiding
GitHub Actions: 889 van 890 tests geslaagd; alle negen MP-04d3b-tests geslaagd.
De enige fout is een verouderde broncode-assertie in MP-04d3a die nog een
vaste wachttijd van 500 ms eist. MP-04d3b gebruikt bewust nextDelay.

## Installatie
Pak deze ZIP uit over de lokale GTBVI-repository met MP-04d3b reeds toegepast.
Overschrijf tests/multiplayer/mp04d3a-network.test.ts. Geen installatiescript,
SQL, versiewijziging of wijzigingen aan productiecode nodig.

## Wijziging
De bestaande test controleert nu de standaardvertraging, aanroep van de
adaptieve planner, reset bij fouten en het plannen met nextDelay. De overige
acht tests en de controles op de aparte statuswatcher en telemetrie blijven
behouden. De functionele 500/800 ms-tests uit MP-04d3b blijven ongewijzigd.

## Verificatie
- Oorspronkelijk testbestand uit MP-04d3a vergeleken met de openbare main-bron.
- Versie 2.0.1 bevestigd via package.json.
- Oude fout gereproduceerd met de broncode uit de aangeleverde CI-uitvoer.
- Alle vijf UI-broncode-asserties van de gewijzigde test gecontroleerd.
- Voor elk van de vier nieuwe asserties gecontroleerd dat het verwijderen
  van de vereiste code de assertie doet falen.
- Negen tests behouden; bestaande statuswatcher-asserties niet gewijzigd.
- Volledige Vitest-suite, typecheck en build nog uit te voeren in GitHub Actions.
  De openbare UI-bronweergave toont nog de oudere implementatie. De lokaal
  aangeleverde CI-uitvoer is daarom gebruikt voor de geïntegreerde UI-code.

## Commitomschrijving
MP-04d3b hotfix: update network regression test for adaptive RPC scheduling

## Openstaand
De praktijktest van de sprintlijnen en de nieuwe RPC-frequentie blijft nodig.
