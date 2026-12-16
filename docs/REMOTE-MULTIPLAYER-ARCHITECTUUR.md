# GTBVI – architectuurvoorstel multiplayer op afstand

## Uitgangspunt

Multiplayer is een algemene GTBVI-dienst. Een spelmodule bepaalt de wedstrijdregels; de algemene dienst verzorgt kamers, spelers, berichten, tijdsynchronisatie en verbindingsstatus. Vluchten, Sprint 8, Eigen Route en toekomstige spellen gebruiken dezelfde transportlaag.

De gekozen doelopstelling is twee spelers op verschillende locaties. Iedere speler gebruikt een eigen browser, eigen GTBVI-installatie en eigen FTMS-trainer. Iedere browser bestuurt uitsluitend de lokaal gekoppelde trainer.

## Waarom een server nodig is

GTBVI wordt als statische webapplicatie via GitHub Pages gepubliceerd. De huidige applicatie heeft geen backend. Voor spelers op verschillende locaties is een externe realtime-dienst nodig; een rechtstreekse browserverbinding is niet betrouwbaar genoeg vanwege NAT, firewalls, wisselende netwerken en het ontbreken van een vertrouwde wedstrijdcoördinator.

De multiplayerdienst moet daarom via HTTPS/WSS bereikbaar zijn en kamers beheren. De browser mag geen geheime servercredentials bevatten.

## Voorgestelde opzet

1. **GTBVI-client** – profiel, lokale trainer, lokale sensorlezingen en weergave.
2. **Algemene multiplayerclient** – maakt verbinding met een wedstrijdkamer, verstuurt lokale meetgegevens en ontvangt de gegevens van de tegenstander.
3. **Realtime wedstrijdserver** – beheert kamers, spelers, rollen, starttijd, serverklok, aanwezigheid en wedstrijdgebeurtenissen.
4. **Speladapter** – vertaalt generieke spelergegevens naar de regels van Vluchten, Sprint 8 of Eigen Route.

De server moet bij voorkeur een gezaghebbende wedstrijdstatus bijhouden. Clients sturen getimestampte meetmomenten; de server valideert volgorde en plausibiliteit, berekent of coördineert de wedstrijdstatus en verspreidt snapshots en gebeurtenissen. De lokale client blijft verantwoordelijk voor het aansturen van de eigen trainer.

## Berichten op hoofdlijnen

- `room:create`, `room:join`, `room:leave`
- `player:ready`, `player:profile`
- `match:countdown`, `match:start`, `match:pause`, `match:resume`, `match:finish`
- `telemetry:sample` (vermogen, cadans, snelheid, tijdstempel; geen hartslag)
- `match:snapshot` (wedstrijdstatus)
- `game:event` (spelgebeurtenissen, bijvoorbeeld power-up activeren)
- `chat:message`
- `connection:state`

Berichten krijgen een wedstrijd-ID, speler-ID, volgnummer en tijdstempel. De server bepaalt de officiële starttijd en levert een gesynchroniseerde serverklok.

## Trainerbeheer

Elke speler krijgt een eigen DeviceManager en eigen control lease. De multiplayerlaag mag nooit een trainer op afstand rechtstreeks aansturen. Zij verstuurt alleen spelinformatie; de lokale speladapter beslist welke instelling op de lokale trainer wordt toegepast.

Voor een latere opstelling met twee trainers op één computer is een afzonderlijke uitbreiding nodig: meerdere onafhankelijke FTMS-adapters en DeviceManagers, elk expliciet gekoppeld aan één speler. Dit is geen vereiste voor de eerste multiplayerdoelstelling (twee locaties), maar de interfaces mogen die uitbreiding niet blokkeren.

## Beveiliging en betrouwbaarheid

- Gebruik WSS en kortlevende kamertokens.
- Bewaar geen geheime sleutels in de statische client.
- Valideer berichtgrootte, type, volgnummer en wedstrijdlidmaatschap op de server.
- Beperk verzendfrequentie en accepteer geen berichten van niet-deelnemers.
- Definieer time-outs, reconnect en een expliciete wedstrijdstatus bij verbindingsverlies.
- Maak de server leidend voor starttijd, rollen en uitslag.
- Behandel vermogensgegevens als door de client aangeleverde meetgegevens; absolute fraudebestendigheid is niet te garanderen.

## Backendkeuze nog open

De huidige repository bevat alleen multiplayer-typen en geen serverimplementatie of hostingconfiguratie. Een geschikte realtime backend kan bijvoorbeeld een WebSocket-server op Cloudflare Durable Objects of een vergelijkbare beheerde dienst zijn. De keuze moet worden gemaakt op basis van kosten, beschikbaarheid, authenticatie, latency, onderhoud en de gewenste beheerlast.

Voor de implementatie zijn een serverproject, deploymentomgeving en configuratie van de publieke WSS-endpoint nodig. Tot die tijd kan de clientarchitectuur en het protocol worden ontworpen en getest met een lokale nepserver, maar echte wedstrijden tussen locaties zijn dan nog niet beschikbaar.

## Gefaseerde uitvoering

1. Definieer generieke wedstrijd- en spelercontracten.
2. Maak een transportinterface en lokale nepserver voor tests.
3. Ontwikkel Vluchten tegen de lokale politie-AI.
4. Ontwikkel de realtime server en twee-client-kamerflow.
5. Koppel Vluchten 1-tegen-1 aan de generieke dienst.
6. Hergebruik de dienst voor Sprint 8 en Eigen Route.
