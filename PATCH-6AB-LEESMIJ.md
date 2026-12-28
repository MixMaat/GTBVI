# GTBVI patch 6A + 6B — menu en trainingsbibliotheek

Basis: aangeleverde GTBVI-main.zip, commit 9aa5bea8cd993359b85aa5e97a3153acdde58205.
Pak dit ZIP-bestand uit over de hoofdmap van dezelfde repository. Geen bestanden verwijderen. GitHub Actions voert de volledige Vitest-suite, typecheck en productiebuild uit.

## Inhoud
- Trainingen: Train with the Rivals als eerste tegel, trainingstegels, zoeken, filteren, sorteren, detail, start, verwijderen, JSON-import/export. Studio-link blijft; offline download blijft bereikbaar via hoofdmenu > GTBVI Studio. Automatische Studio-inbox bij openen, terugkeren, focus en storage-events. Bestaande lokale opslagsleutels blijven behouden.
- Intensiteit: geplande duurgewogen gemiddelde ERG-doelwaarde (<65, 65 tot <85, >=85% FTP); gemengd en SIM onbekend. Geen gemeten inspanning of TSS. Geen laatst-gereden-filter.
- Eigen Route: direct naar routekiezer; regels en Studio-link behouden, automatische inbox, omgevingskeuze in detail. GPX/JSON-import en export behouden. Samen rijden voorlopig niet zichtbaar.
- Visuele omgevingstegels gebruiken bestaande assets (bij rijdende spellen voorbeelden uit de afzonderlijke lagen). Vluchten behoudt de gedeelde solo/online-keuze om lobbygedrag niet aan te passen. Sprint 8 krijgt de nieuwe keuze in 6C; huidige scène behouden.
- Speed/Achtervolging: duur alleen zichtbaar bij Tijdrit; waarde blijft bewaard. Kluis Vermogen/Cadans: titel, artwork en toelichting. Instellingen: profiel- en historieduplicaten weg, geavanceerde functies ingeklapt. Hoofdmenu, profiel, historie, rivalen en menuknoppen: tussenruimte.
- Geen gewijzigde spelmodellen, beloningen, trainerbesturing, multiplayertransport of Supabase. Geen migraties.

## Controle
TypeScript-transpilatie/syntaxiscontrole op de broncode en gewijzigde tests geslaagd; gerichte catalogussmoketest (intensiteit en sortering) geslaagd. Nieuwe UI-tests toegevoegd, oude routenavigatietests aangepast. Reviewstudio-JavaScript syntactisch gecontroleerd. De lokale Chromium-proef liep vast in de testomgeving (timeout zonder resultaat); geen geslaagde visuele/browsertest claimen. Volledige tests, typecheck, productiebuild, online multiplayer, PWA en fysieke trainer niet uitgevoerd.

## Reviewstudio
`docs/review/GTBVI-Reviewstudio-6AB.html`: nieuwe interactieve versie, zelfde import/export en opslagsleutels. Exporteer eerst vanuit de oude versie en importeer desgewenst in de nieuwe. De Eindhoven- en PSV-assets staan als ontwerp voor patch 6C, niet als geïmplementeerde functie.
