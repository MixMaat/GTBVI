# GTBVI - Eindhoven & PSV (2.0.0-beta.49)

Patch op de meegeleverde GTBVI-main (beta.47, commit 25f87dc65144206f77bf337fb5bf0efd48e6103b).

## Installatie
1. Pak de ZIP uit in de hoofdmap van GTBVI, waar package.json, src/ en public/ staan. Laat bestaande bestanden overschrijven. De ZIP bevat alleen nieuwe/gewijzigde bestanden, geen volledige repository.
2. Controleer met `npm ci`, `npm test`, `npm run typecheck` en `npm run build`, of laat de bestaande GitHub Actions-workflow dit doen.
3. Voor online multiplayer: voer in de Supabase SQL Editor de meegeleverde, bijgewerkte `supabase/gtb_lobby_vault_upgrade.sql` uit als de bestaande lobby deze upgrade gebruikt. Dit vervangt de bestaande lobbyfunctie met dezelfde versie inclusief de twee nieuwe toegestane spelers-ID's. De basisvariant `gtb_lobby_v1.sql` is ook bijgewerkt voor nieuwe installaties; draai deze oudere basisvariant niet over een al geupgrade lobby heen. Er is geen wijziging aan bestaande profielgegevens nodig.

## Wat is toegevoegd?
- Eindhoven als vierde tegel bij Vluchten, Eigen Route, Sprint 8 en FTP. Iedere spelmodus onthoudt de eigen keuze. Alle oude omgevingen blijven beschikbaar. Eindhoven wordt als losse lagen met parallax, herhalende weg en stoep, gebouwen en straatobjecten getekend.
- Sprint 8 in Eindhoven gebruikt uitsluitend de drie PSV-publieksstrips; andere omgevingen behouden het bestaande publiek. Geen wijziging in spelregels of vermogensdoelen.
- Philips Stadion als vijfde trainingstegel bij gewone en rivalentrainingen. Het is de aangeleverde afbeelding van de binnenkant van het stadion.
- PSV-wielrenner en PSV-wielrenster in bestaande en nieuwe profielen, met de aangeleverde 4x2 spritesheets. De spelerweergave gebruikt de profielkeuze; de politie blijft politie. Bij Vluchten blijft de standaardfietser de oorspronkelijke vluchter. Online wordt de omgeving lokaal per speler gekozen (niet gesynchroniseerd).
- De aangeleverde 17 WebP-bestanden uit de nieuwste assets-ZIP zijn ongewijzigd overgenomen. Alleen een extra voorbeeldtegel is samengesteld. De transparante marges van de nieuwe skyline en gebouwen worden bij het tekenen gecropt, zodat zij op de juiste hoogte aansluiten.

## Controle
Uitgevoerd: broncode-typecontrole met lokaal beschikbare TypeScript 5.8.3 en tijdelijke Vite-typedeclaraties; 30 gerichte tekencontroles met gesimuleerde canvascontext en echte assetafmetingen (verschillende schermformaten, afstanden, met/zonder publiek), keuzeopslag per spel, profiel-ID's/lokale lobby en stadionkeuze; controle dat de geleverde assetbytes overeenkomen met de nieuwste ZIP. Aanvullende Vitest-regressietests zijn opgenomen. De volledige Vitest-suite en Vite-build konden hier niet worden uitgevoerd: de npm-afhankelijkheden waren niet beschikbaar in de offline cache. Test na installatie ook de daadwerkelijke animaties, beeldnaden en multiplayer in de browser. Er is geen GitHub- of Supabase-wijziging op afstand uitgevoerd.
