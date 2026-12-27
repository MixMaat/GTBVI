# GTBVI patch 2 — presentatie
Basis: GTBVI-main (1).zip plus patch 1. Kopieer src en public over de repository; behoud de overige bestanden. app.ts bevat ook de imports uit patch 1; menu-standard.css is voor de zekerheid meegeleverd.

- Generieke spellen: titel, HUD boven de scene, bediening eronder, 3x backing-resolutie zonder wijziging van logische coordinaten. Speed en Achtervolging krijgen primaire HUD-waarden; dubbele snelheidstekst in Speed verwijderd. Waarschuwingsbalken blijven behouden.
- Training: vier opgeslagen cosmetische locaties, vaste achtergrond, bestaande gekozen fietser en Kluis-rollerbank; cadans stuurt de animatie, pauze stopt die. Het bestaande trainingsprofiel blijft onder de scene in hetzelfde canvas. Alle vier gebruiken voorlopig dezelfde bestaande kluisruimte als fallback. Zie public/assets/training/LEESMIJ.txt voor de definitieve bestanden.
- Vluchten: fallback-gebouwen bewegen naar links. Speed/Achtervolging: bewegende fallback tijdens laden van assets; bestaande parallax en afstandsberekening behouden.
- Sprint 8, FTP, Route, Kluis en multiplayer: gedeelde knopstijl en waar toepasselijk HUD-tegelstijl; eigen scene, HUD-indeling en resultaten behouden. Geen volledige herbouw van deze custom views.
- Eindschermen: gedeelde titel-, knop- en tabelstijl.

Controle: TypeScript transpile-syntaxcontrole op gewijzigde TS-bestanden geslaagd. Training-module, Achtervolging en spelregeldata byte-voor-byte gelijk aan origineel; Speed buiten renderfunctie gelijk. Geen volledige build, typecheck, browser- of trainertest: npm ci --offline strandt op ontbrekend xmlchars 2.2.0. Controleer via GitHub Actions en simulator voordat de patch als definitief wordt beschouwd. De daadwerkelijke parallax, responsieve layout en multiplayer zijn niet runtime geverifieerd.
