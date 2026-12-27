# GTBVI – Patch A5

Basis: GTBVI-main (3) met de aangeleverde patches tot en met A4.1 in de afgesproken volgorde. Dit archief bevat uitsluitend gewijzigde en nieuwe bestanden. Pak het uit over de hoofdmap van die versie (waar `package.json` staat); laat bestaande bestanden overschrijven. Maak vooraf een commit of reservekopie. Voeg daarna de wijzigingen toe aan de repository. Er zijn geen assets vervangen of bestanden verwijderd.

## Wijzigingen

- Eigen Route: uitsluitend landscape, met een afzonderlijke grote kaartkolom (40% breedte), groter spelbeeld, compacte HUD, hoogteprofiel met bestaande verticale voortgangslijn, segmenten en bedieningsrij. Portrait is niet heringedeeld. Andere spelindelingen zijn behouden.
- Kluis: expliciete niet-krimpende ruimte voor de bestaande kluisafbeeldingen. De eerste werkelijke cadanscode is zichtbaar in de warming-up bij Cadans en Combinatie; geen voortgang vóór de kluisfase.
- Actieve solorit: één knop `Stop` zonder bevestigingsdialoog. Trainerbesturing wordt vrijgegeven. Ook verbindingsverlies, voortijdig stoppen en interne fouten leiden naar een resultaatkaart.
- Ritten vanaf 10 seconden worden opgeslagen. Kortere ritten krijgen wel een eindscherm. Free Ride is een open rit en geldt bij normaal Stop als afgemaakt. Voortijdig beëindigde spellen blijven afgebroken; geen geldige score, persoonlijk record of FTP-resultaat. Reeds behaalde tussenresultaten zijn herkenbaar als voorlopig. De kaart toont per modus verschillende resultaten.
- PNG-resultaatkaart met deelmenu of download als terugval; TCX-export blijft. Opnieuw en Naar hoofdmenu. Ook in de ritgeschiedenis is een PNG beschikbaar.
- Geen uitbreiding van de online multiplayerlogica; die volgt in een afzonderlijke fase.
- De afzonderlijk geleverde `GTBVI-Reviewstudio-A5.html` bevat de A5-tab met interactieve voorbeeldkaarten, bestaande kluisassets en een schematische Eigen Route-landscape-indeling. De voorbeelden zijn geen opnamen van de uitgevoerde app.

## Validatie

Uitgevoerd: broncode-typecontrole (`tsc`, met tijdelijke Vite-typeverklaringen vanwege ontbrekende npm-dependencies), syntaxcontrole van alle gewijzigde TypeScript-bestanden, twee JavaScript-bestanden en de Reviewstudio-scripts; 14 gerichte smoke-tests van de echte spelmodules, doelcadans, resultaatstatus en opslagregels. Alle geslaagd. De bestaande UI-regressietests zijn aan het nieuwe gedrag aangepast maar konden niet worden uitgevoerd. `npm ci --offline` strandde op een ontbrekende dependency in de npm-cache (`xmlchars`). De volledige Vitest-suite, productiebuild, browserweergave en fysieke trainer zijn niet getest; het beschikbare Chromium blokkeerde de lokale testpagina.

## Controle op de eigen installatie

```sh
npm ci
npm run typecheck
npm test
npm run build
node tests/a5-smoke.cjs
```

Controleer vervolgens op de telefoon: Eigen Route in landscape en portrait; de vier kluiskaarten in beide oriëntaties; doelcadans gedurende warmup; Stop, opnieuw starten en verbindingsverlies; een geldige en een onvoltooide FTP-test; opslag en delen van het PNG-bestand. Test het trainer-stopcommando eerst in de simulator en daarna met de smarttrainer. Bij een regressie: herstel de commit van A4.1.
