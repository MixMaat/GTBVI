# MP-08 — Open de Kluis 1-tegen-1

## Uitgangspunt

GTBVI 2.0.1, main 4ea413b9dbf5f1c8fd1d305c52ae8460c3b009dc (MP-07correctie). De lokale HEAD en origin/main zijn gelijk. Een rechtstreekse remote-controle is geprobeerd, maar GitHub was niet bereikbaar vanuit de testomgeving. De twee lokaal afwijkende MP-07-documentatie-/installerbestanden zijn niet aangeraakt of opgenomen. Controleer bij het toepassen dat de relevante broncode nog overeenkomt met deze main.

De bestaande MP-05-buildcontrole, centrale fietsersregistratie, lobby, matchveiligheid (MP-04e1), kluis-RPC en MP-07 Co-op blijven leidend. MP-08 verandert de 1v1-afhandeling in dezelfde UI; geen tweede backend/spelmodel. Geen versie-, workflow-, asset-, trainerprotocol- of Supabase-wijziging.

## Spelregels (ongewijzigd bij geldige meetgegevens)

- Warming-up 30 s, countdown 7 s, ronde 1 90 s, herstel 30 s, ronde 2 90 s, cooling-down 30 s: 277 s na de gezamenlijke start van het spelmodel.
- Eerste ronde: gekozen kraker opent, bewaker sluit. Tweede ronde: rollen wisselen, deur opnieuw 50%.
- Beide leveren vermogen in verhouding tot hun eigen FTP; cadans is geen vereiste voor 1v1. De beweging van de deur en de integratie van de buitverdeling volgen de bestaande formule exact.
- Bij volledige geldige meetgegevens is de totale modelbuit 18.000 dollar (100 dollar per actieve seconde, verdeeld volgens de deurstand). De bestaande afronding naar gehele dollars in de presentatie blijft behouden.
- De host bepaalt de gedeelde fase, ronde, deurstand en score. Gast en host tonen dezelfde terminale hoststatus, nergens een onafhankelijk berekende winnaar. De rol staat in de score-HUD.
- Nul watt is een meetwaarde; een ontbrekende, negatieve, niet-eindige, gestopte, toekomstige of te oude meting niet.

## Synchronisatie, uitval en afbreken

- Gebruik de bestaande 2 s meetgegevensgrens van MP-07, inclusief conservatieve roundtrip- en cacheleeftijd. De lokale actieve meting moet eveneens geldig zijn. Bij ontbrekende metingen loopt de spelfaseklok door, zonder nieuwe buit of deurbeweging door die metingen. De vaste faseovergangen blijven gelden, inclusief reset van de deur bij rondewisseling. Een vertraagde hostlus (>1 s) krijgt geen achteraf toegekende score op basis van één meting. Daarom kan een volledig doorlopen wedstrijd bij meetgaten minder dan 18.000 dollar aan buit opleveren.
- De bestaande lokale trainerbeveiliging (3 s RPC, 5 s peer, trainer en app-zichtbaarheid) wordt niet verzwakt. De bestaande spelspecifieke 10 s grens voor ontbrekende geldige gegevens leidt tot stoppen. Geen gezamenlijk pauzeren of automatisch hervatten.
- STOP WEDSTRIJD maakt de eigen trainer direct vrij; de client stuurt alleen nog een stopstatus met null-metingen. De andere client stopt bij ontvangst daarvan. Gebruik de bestaande 5 s stopbevestigingsperiode van MP-07, gecontroleerd tussen requests; een lopend RPC-verzoek kan de feitelijke bevestigingstijd verlengen. Een serverafwijzing is terminaal. Nooit automatisch trainerbesturing opnieuw activeren.
- Onderscheid afgerond en afgebroken met nieuw optioneel veld versusOutcome in de bestaande hoststatus. Afgebroken of niet-bevestigde wedstrijden tonen geen winnaar of officiële eindbuit. Alleen een geldige, voltooide tweede ronde met terminale hoststatus en integere score binnen de bestaande maximale buit toont de winnaar/gelijkspel. Geen fictieve uitslag bij een onbereikbare server. Bevestigde terminale weergave stopt timers en voorkomt een dubbele cleanup-stop.
- De bestaande RPC bewaart host-JSON; dit is gedeelde uitkomst via het bestaande protocol, geen server-onafhankelijke berekening, anti-cheatbewijs of permanente resultaat-/beloningsregistratie. Die onderdelen zijn nog niet gerealiseerd. Geen nieuwe beloningsuitkering bij deze patch.
- Co-op behoudt de bestaande rol-/modelberekeningen, keuze, trainerinstellingen en resultaatweergave. De gedeelde stopafhandeling wordt hergebruikt; singleplayer en versus-irrelevante modi zijn niet aangepast.

## Installatie

1. Controleer actuele main, op basis van MP-07correctie; sluit actieve multiplayerwedstrijden. Pak enkel de MP-08-ZIP uit in de repositoryhoofdmap; de paden zijn relatief.
2. Bekijk de Git-diff. Deze patch bevat 8 bestanden (vijf bronbestanden, twee tests en deze documentatie). Laat MP-05 en MP-07 staan. Oude installatie-/herinstallatiescripts niet opnieuw uitvoeren: MP-08 bouwt verder op de reeds gewijzigde UI.
3. Commit en push zelf, bijvoorbeeld: MP-08: synchronize vault versus rounds and safe terminal results.
4. Wacht op succesvolle GitHub Actions en productiepublicatie. Open beide clients opnieuw met exact dezelfde actuele build, maak een nieuwe 1v1-lobby en test met twee simulatoren.
5. Geen SQL uitvoeren. Terugzetten: revert alleen deze MP-08-commit en publiceer dezelfde oude build op beide clients.

Let op: bij de broncontrole waren docs/multiplayer/MP-07-vault-coop.md en scripts/apply-mp07.mjs lokaal weer afwijkend van de gecommitte MP-07correctie. Als dit inderdaad de oude MP-07-ZIP is, herstel alleen die twee bestanden uit HEAD voordat je een nieuwe commit maakt. Deze MP-08-patch overschrijft ze niet.

## Praktijktest

1. Twee spelers, verschillende FTP's, gelijke relatieve inspanning, start als gast-kraker/host-bewaker en omgekeerd. Controleer dezelfde fase, rolwisseling, deurstand en score aan beide kanten.
2. Verhoog/verlaag het vermogen relatief; controleer bewegingsrichting, beide scorebedragen en geen cadansafhankelijkheid. Beide rondes en cooling-down moeten verlopen.
3. Kort ontbrekende meting (simulator): klok blijft doorlopen, geen nieuwe buit of deurbeweging; geldig nulvermogen is daarentegen een meetwaarde. Geen pauze. Bij langere uitval blijft de bestaande veiligheidsafhandeling leidend.
4. Stop als gast en in een nieuwe wedstrijd als host. Lokale trainerbesturing stopt direct, medespeler volgt zodra de stopstatus aankomt. Geen winnaar/eindbuit voor afgebroken duel. Bij serververlies geen bevestigde uitslag. Geen extra stop op TERUG na een bevestigde terminale toestand.
5. Herhaal een volledig duel en beoordeel einduitslag aan beide kanten. Test ook Co-op opnieuw, bij voorkeur met twee simulatoren voordat fysieke trainers worden gebruikt.

## Werkelijk uitgevoerd

- TypeScript: volledige typecontrole op een tijdelijke kopie van de actuele lokale broncode met MP-08 en alle tests: geslaagd.
- Vitest 2.1.9: 238/238 tests in 31 bestanden, alle multiplayer- en kluistests. 15 nieuwe MP-08-tests, waaronder zeven gemounte UI-tests in jsdom: twee clients door alle fases en rolwissel, gelijkspel en gelijke bevestigde eindresultaten; meetgat; host en gast stoppen; onbevestigde stop; serverafwijzing; bestaande Co-op rolbesturing en stop. De netwerkrelay is gesimuleerd; geen live Supabase.
- De tests zijn werkelijk uitgevoerd via Vitest's programmatic runner met dezelfde jsdom-setup en versieconstante, in de kopie. De oorspronkelijke repository is niet gewijzigd.
- Niet uitgevoerd: volledige overige testsuite, productiebuild, live Supabase-meting, fysieke trainers, twee echte browsers of Reviewstudio-integratie. Deze blijven praktijk/CI-controles. Geen directe wijziging aan GitHub of Supabase; geen versie-bump.
