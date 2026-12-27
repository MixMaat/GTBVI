# GTBVI — ontwerpvoorstel patch 2 (nog niet uitgevoerd)

## Gemeenschappelijke spelweergave
Vaste zones: titel/modus; algemene HUD; primaire spelinformatie; scène; bestaande bediening. Op brede schermen HUD in één rij waar mogelijk, op smalle schermen meerdere rijen. Gebruik Orbitron voor labels en bediening, Bungee voor primaire spelwaarde. Houd bestaande assets, animaties en spelmeldingen. Tijd, snelheid, vermogen, cadans en hartslag in vaste relatieve volgorde voor zover aanwezig; afstand, versnelling, helling en %FTP uitsluitend waar relevant en beschikbaar. Geen nul voor ontbrekende sensordata. Geen dubbele cijfers in canvas en HUD tenzij functioneel nodig. Behoud alle bestaande acties, spelstatussen en resultaten.

| Spel | Voorstel voor scène en HUD | Specifieke controle |
|---|---|---|
| Vluchten | Wanted-sterren, afstand politie en status prominent; bestaande power-ups, radio, bediening behouden. | Fallback-gebouwen bewegen nu naar rechts door positieve offset; uitsluitend renderpositie corrigeren. |
| Sprint 8 | Sprintnummer, fase, tijd en vermogen prominent; sprintvisualisatie, tegenstander, verhaal, tijdlijn en uitbetaling behouden. | Controle per warming-up, sprint, herstel, cooling-down en eindresultaat. |
| Speed | Actuele snelheid en minimumsnelheid naast elkaar; bestaande waarschuwing en score; overige fietsdata secundair. | 360×240 canvas, afstand×3; beweging daadwerkelijk testen, ook bij nul snelheid en pauze. |
| Achtervolging | Afstand verdachte en bestaande dynamische doelzone prominent; bestaande waarschuwingsbalk behouden; score en fietsdata secundair. | 360×240 canvas, afstand×3; verdachtepositie en doelzone blijven gebaseerd op huidige state. |
| FTP-test | Doelvermogen, actueel vermogen, fase en tijd centraal; bestaande FTP-indicatie en scène behouden. | Geen aanpassing aan FTP-protocol of visuele faseovergangen. |
| Route rijden | Routeprofiel, kaart, helling en voortgang behouden; vaste fiets-HUD en bediening. | Controle bij routewissel, zoom en verschillende hellingen. |
| Trainingen | Trainingsprofiel, fase, doel en actuele waarde centraal; bestaande ERG/SIM-gegevens. | Controle bij segmentovergang, zonder weerstand of schema te wijzigen. |
| Open de kluis (vermogen/cadans/combinatie) | Bestaande kluisscène, alarmen, code, doelzone, tijd en buit behouden; HUD en bediening uniformeren. | Controle van alle fasen en selectie, zonder alarm- of openingsregels te wijzigen. |
| Multiplayer (Sprint 8, Vluchten, kluis co-op/1v1) | Zelfde HUD-stijl met duidelijk onderscheid eigen/andere speler, rol en resultaat. | Beide perspectieven, netwerkstatus en bestaande wedstrijdresultaten. |

## Parallax en schaal
Broncode: speed/game.ts en achtervolging/game.ts integreren gemeten snelheid naar afstand en roepen scenery(360,240,105,205,distance*3) aan. vluchten/render.ts gebruikt distanceM*5 en 720×440 met weggrenzen 248/368. scenery-627.ts gebruikt x=i*spacing-travel+spacing*.5; positief travel geeft linkswaartse beweging. Vluchten fallback gebruikt b.x + distanceM*1.8 en is dus afwijkend. Dit is statisch vastgesteld, niet runtime bewezen.

Voorstel: gemeenschappelijk visueel referentiekader, hogere backing-resolutie waar nodig, behoud logische coördinaten en aspect ratio totdat een zuiver visuele transformatie is getest. Geen verandering van afstanden, botsingen, waarschuwingen, snelheid of score. Verre lagen langzaam, voorgrond sneller, wegdek snelst; niet-herhalende zon/sky mag stilstaan. Test elke beschikbare omgeving bij 0, 10, 30, 50 km/u, pauze/hervat, lange rit, faseovergang en ontbrekende snelheidsdata. Controleer tegelnaden, schaal, wielcontact en tegemoetkomend verkeer. Gebruik bestaande parallaxrichtingstest plus tests voor individuele lagen en fallback. Kluis heeft een eigen grotendeels stationaire scène: geen kunstmatige scroll toevoegen.

## Eindschermen en acceptatie
Uniforme resultaatkop, bestaande primaire score/resultaat, overige metrics en bestaande navigatie. Geen nieuwe resultaten berekenen. Test desktop, tablet, telefoon en laag landschap; geen overlap, witte knoppen of afwijkende fonts. Voer contracttests, typecheck, volledige tests en build uit. Vergelijk spelmodellen en spelregeldata byte-voor-byte met basis; alleen presentatiebestanden of strikt afgebakende renderfuncties wijzigen. Test simulator en echte trainer, multiplayer met twee clients. Pas patch 2 pas toe na goedkeuring van de menu's.
