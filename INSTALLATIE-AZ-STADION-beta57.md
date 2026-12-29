# GTBVI 2.0.0-beta.57 - AZ Stadion en AZ-supporters

## Installatie

Deze patch is incrementeel ten opzichte van beta.56. Pas eerst beta.55 en beta.56 toe als deze nog niet in je repository staan. Pak de ZIP uit in de hoofdmap van GTBVI (naast package.json), laat bestaande bestanden overschrijven, commit en push naar GitHub. Geen Supabase-migratie nodig. Geen bestanden hoeven verwijderd te worden.

## Omgevingen

- Alkmaar: altijd de drie AZ-supportersgroepen, ook in spellen die normaal geen publiek tekenen. Het publiek wisselt doorlopend af en is aan de wegzijde geplaatst, met een hoogte van 30% van de horizon en parallaxfactor 0,80. De bestaande stad/veld-sequentie blijft gelijk.
- AZ Stadion (id `az-stadion`): nieuwe rijdende omgeving in Sprint 8 (solo en online), Eigen Route en FTP-test; zelfstandig naast Philips Stadion, Eindhoven en Alkmaar. De afzonderlijke trainingsomgeving `Uitzicht op AZ Stadion` blijft ongewijzigd.
- Beide stadions gebruiken dezelfde renderer, exacte positionering en snelheden: lucht 0%, dak 72%, onderste tribunes 75%, grasrand en publiek 86%, veld 100%. Publiek is 42% van de horizon hoog; voeten op 28% van de velddiepte. AZ wisselt beide aangeleverde dak- en tribunestroken af. De bestaande PSV-assets, uitsnedes en weergave blijven behouden.
- Het bijgeleverde layout-JSON bevat oudere parallaxfactoren dan de actuele Philips-renderer. Daarom is het niet als runtime-config overgenomen: de actuele beta.56-geometry is leidend, zoals gevraagd.
- Sprint 8 (solo en online) en FTP: achtergrond naar rechts; Eigen Route: naar links. Alle overige Alkmaar-richtingen blijven ongewijzigd.
- Aantallen: Sprint 8/Eigen Route/FTP ieder 8; Vluchten 6; Speed/Achtervolging ieder 5; Trainingen 8.
- Nieuwe 640x360 previews zijn opgebouwd uit de echte rendererlagen en staan zowel in de spelassets als in public/assets/scenery voor het Playbook. Studio online/offline biedt AZ Stadion als routevoorkeur. Reviewstudio bijgewerkt.

## Controle

- TypeScript: alle src-bestanden gecontroleerd met tsc, met een lokale vervangende ImportMeta-declaratie wegens ontbrekende Vite-pakketten; geen fouten.
- Gerichte Node-renderersimulatie met werkelijke afbeeldingsafmetingen: beide stadions, relatieve laagbewegingen, publiekshoogte, 6 Alkmaar-spellen, vaste strokenvolgorde, beide richtingen, portrait/landscape, laadfallback, aantallen, gescheiden voorkeuren en route-JSON gecontroleerd.
- Werkelijke WebP-aansluitranden van dakvarianten, tribunestroken, lucht, gras en grasrand pixelmatig gelijk; nieuwe previews visueel beoordeeld. Playbook-afbeeldingspaden en HTML-script-syntax gecontroleerd.
- Bestaande verwachte aantallen/keuzes bijgewerkt, regressietests voor AZ toegevoegd. Vitest kon niet worden uitgevoerd: npm-afhankelijkheden ontbreken in lokale cache (npm ci --offline: ENOTCACHED). Volledige tests, Vite-build en reguliere typecheck via GitHub Actions.
- Praktisch nog controleren: Sprint 8 solo/online, Eigen Route, FTP, de mobiele weergave en langdurige parallax tijdens een rit. Geen daadwerkelijke online of smarttrainertest uitgevoerd.
