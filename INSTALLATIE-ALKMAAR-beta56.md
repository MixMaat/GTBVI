# GTBVI 2.0.0-beta.56 – Alkmaar en AZ Stadion

## Installatie
- Uitgangspunt: repository met beta.55 (PSV/AZ-profielen en Playbook-correctie).
- Pak deze ZIP uit in de hoofdmap van de repository en laat gewijzigde bestanden overschrijven. Commit en push naar main. De ZIP bevat alleen nieuwe en gewijzigde bestanden.
- Geen nieuwe Supabase-migratie voor deze patch. De eventuele SQL-update uit beta.55 blijft wel van toepassing.

## Wijzigingen
- Alkmaar in alle zes buitenspellen. De bestaande omgevingen blijven beschikbaar. De stad/velden volgen een vaste lus met overgangsstroken; negatieve reisafstand doorloopt dezelfde stroken in omgekeerde volgorde, zonder de beelden te spiegelen.
- Waagplein met kaasmarkt, grachtgevels, historische marktsfeer, AFAS Stadion (buitenzijde) en tulpenvelden. Losse marktobjecten bewegen mee met hun eigen stadstegel. De losse brug is niet willekeurig geplaatst: de grachttegel bevat al een brug.
- Acht trainingslocaties, inclusief het penthouse met uitzicht op AZ Stadion. Beschikbaar bij Trainingen en Train with the Rivals; vaste achtergrond tijdens trainen.
- 16:9-previews, Studio (online en offline HTML), Playbook, Reviewstudio en regressietests bijgewerkt.
- Geen verandering in spelbalans, profielen, trainerbesturing of netwerkprotocol.

## Praktijkcontrole na publicatie
- Kies Alkmaar in elk buitenspel. Controleer dat de weg en lagen tegen de fietsrichting in bewegen. Sprint 8 (solo en multiplayer), FTP en Vluchten solo: naar rechts schuivende achtergrond; Eigen Route, Speed, Achtervolging en de bestaande rechtsgerichte multiplayer-Vluchten: naar links schuivende achtergrond.
- Laat de lus voldoende lang doorlopen om beide stads-/veldovergangen te zien. Controleer ook een klein scherm.
- Kies de AZ-trainingsruimte in Trainingen en bij een rivaal, controleer de positie van de fietsers. Sla een route of training met de nieuwe voorkeursomgeving op in Studio en importeer deze.
- GitHub Actions voert de volledige Vitest-suite, typecheck en productiebuild uit. Online multiplayer en fysieke trainer zijn niet getest in deze patch.
