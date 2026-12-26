# GTBVI 6.26 — beta.40
Incrementele patch over 6.23–6.24 en de herziene 6.25. Overschrijf bestanden inclusief src/app.ts (de lokale basis bevat geen lobby-optie rules). Behoud eigen wijzigingen door eerst een diff te bekijken.
- Trainerlease gebruikt het actuele spel als eigenaar.
- Kluis solo stopt bij 10 seconden ontbrekende vereiste sensordata; multiplayer geeft trainer vrij bij langdurige uitval. Dit is een nieuwe veiligheidskeuze, nog in praktijk te testen.
- Cadansdoel uit vorige ronde wordt niet meer getoond als nieuwe code nog niet is aangemaakt.
- Bestaande spelregels, assets en power-upduur blijven behouden. Geen nieuwe SQL; eerdere gtb_chase_v1.sql en bestaande kluis-RPC's blijven vereist.
- Reviewstudio: docs/review/GTBVI-Reviewstudio-6.26.html.
- Geisoleerde strikte TypeScript-check met tijdelijke Vite-declaraties geslaagd; volledige npm typecheck/test/build geblokkeerd door ontbrekende dependencies. Nieuwe regressietest nog niet met Vitest uitgevoerd. Geen browser-, Supabase- of trainertest. Controleer alle vijf kluisvarianten, uitval, teruggaan, rolwisseling, geluid en mobiele layout. Grafische herwerking niet uitgevoerd.
