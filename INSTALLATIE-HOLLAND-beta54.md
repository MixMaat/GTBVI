# GTBVI 2.0.0-beta.54 — Holland, De Stal en Eigen uitzicht

## Installatie
Pak deze patch uit over beta.53 in de repository. Overschrijf bestaande bestanden. De patch bevat uitsluitend nieuwe en gewijzigde bestanden. Commit/push naar main; laat GitHub Actions de volledige testset, typecheck en productiebuild uitvoeren. Geen Supabase-migratie nodig. Eerdere stadionpatches blijven vereist.

## Gebruik
- Sprint 8, Eigen Route, FTP: zes omgevingstegels; Vluchten: vijf; Speed en Achtervolging: vier. Holland is nieuw; bestaande keuzes blijven behouden.
- Trainingen: zeven tegels, waaronder De Stal en Eigen uitzicht. Kies Trainingen > Trainingsomgeving / eigen foto of open een training/coach. Kies Foto kiezen (JPG/PNG/WebP tot 20 MB). Selecteer daarna Eigen uitzicht in de trainingsdetails. Foto wordt gecentreerd bijgesneden naar 1389 x 736 en als begrensde JPEG lokaal in de browser opgeslagen; geen upload, geen synchronisatie. Standaarduitzicht herstellen verwijdert de foto. Een foto per browser/origin; bij gewiste browsergegevens verdwijnt deze. Andere apparaten hebben een onafhankelijk uitzicht.
- Studio (web en offline HTML): optionele Voorkeursomgeving per handmatige route, kaart-route of training. JSON en Opslaan in GTBVI behouden de keuze. Bij openen van de details wordt de voorkeursomgeving geselecteerd; de speler kan deze voor de rit aanpassen. GPX bevat geen voorkeursomgeving. Persoonlijke foto's worden niet in JSON opgenomen. De keuze wordt niet aan andere online spelers opgelegd.
- Playbook: gebruikersgerichte uitleg; productie-/promptverwijzingen verwijderd. Reviewstudio 6AB bijgewerkt. Multiplayerpatch 7 is niet gewijzigd.

## Assets en ontwerp
Alle 35 aangeleverde WebP-bestanden konden worden gedecodeerd; de horizontale randpixels zijn gelijk binnen en tussen de skyline- en landschapsvarianten. Transparant raam exact x=264, y=112, w=1389, h=736; buiten het raam volledig dekkend. Holland gebruikt een vaste lucht, horizon, landschapsvarianten, berm, weg en losse dieren/gebouwen/bomen/hekwerk. Het bruggetje is meegeleverd maar niet willekeurig geplaatst: een brug moet bij een sloot passen. De bestaande weg- en wielposities zijn niet gewijzigd. Geen aanpassing aan spelbalans, trainerbesturing of beloningen.

## Gerichte controles uitgevoerd
- Decode, afmetingen, alpha, binnen- en kruisvariant-randpixels.
- 30 canvasrenders met de daadwerkelijke Holland-renderer en WebP-assets, zes verhoudingen en vijf positieve/negatieve afstanden; 3 trainingsrenders (stal, standaardraam, lokaal testbeeld).
- Gerichte TypeScript-broncontrole met Vite-declaraties, syntaxtranspilatie van gewijzigde TS-bestanden, syntaxcontrole Studio/Playbook/Reviewstudio, en uitvoercontrole van de Studio-functies voor kaart, routeprofiel en training.
- Bestaande tests bijgewerkt voor aantallen/IDs; nieuwe tests voor richting, previews, raamcompositie, lokale foto, Studio-voorkeur en Playbook. De volledige Vitest-suite en productiebuild zijn NIET lokaal uitgevoerd. Geen live browser-, online-, offline-PWA- of fysieke trainertests uitgevoerd.

## Praktijktest na publicatie
1. Kies Holland in alle zes spellen, test beide oriëntaties en controleer richting en variatie. Test online Sprint 8/Vluchten met verschillende lokale omgevingen.
2. Open Trainingen, kies De Stal, start een simulatie. Kies vervolgens Eigen uitzicht, upload een foto, start een training, herlaad de pagina en controleer behoud/preview. Herstel het standaarduitzicht. Herhaal op een mobiel apparaat.
3. Maak in Studio een route met Holland en een training met Eigen uitzicht; sla beide op in GTBVI of exporteer/importeer JSON. Open de detailpagina's en controleer de voorselectie. Wijzig de tegel handmatig en start. Test ook kaart-route.
4. Open Playbook en Reviewstudio; controleer navigatie en bestaande import/export. Controleer CI voordat je een fysieke trainer gebruikt.
