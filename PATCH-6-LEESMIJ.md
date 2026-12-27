# Patch 6 - menu en Studio
Uitpakken over de repository na patch 4/5, BUSTED en hoogtefix. Geen spelmechanica gewijzigd.
Online Studio: /GTBVI/studio/; los HTML: /GTBVI/studio.html. Beide menu's hebben links. De PWA heeft een eigen scope en cache. Installeer online, wacht tot de service worker is geinstalleerd en open opnieuw voordat je offline test.
Opslaan in GTBVI schrijft een uniek overdrachtsitem in lokale browseropslag. De game valideert en importeert bij openen/verversen van de betreffende bibliotheek. Geen automatische ritstart. Bij gescheiden browseropslag of file:// gebruik JSON. Concept opslaan/openen is lokaal per editor. Kaartdiensten vereisen internet. Geen cloudsync.
Tests: HTML inline JavaScript en service worker syntax gecontroleerd. Volledige build/typecheck geblokkeerd door ontbrekende npm dependencies. Test op twee mobiele platforms, offline PWA, import van kaart/handmatige route/training en behoud van bestaande bibliotheek. Multiplayer niet gewijzigd.
