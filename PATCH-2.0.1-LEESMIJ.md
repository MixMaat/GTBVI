# GTBVI 2.0.1

Installeer bovenop de premium BUSTED-patch en de voorafgaande grafische updates. Pak de ZIP uit in de repositoryhoofdmap en overschrijf de bestanden. Geen nieuwe dependencies of databasewijzigingen.

- Versie 2.0.1 in package.json, package-lock.json, Playbook en Reviewstudio.
- Na de BUSTED-cinematische animatie (5,2 s) verschijnt BEKIJK RESULTAAT in Vluchten solo, Speed, Achtervolging, Most Wanted FTP Survival en bij de gepakte vluchter in multiplayer. Het eindbeeld blijft staan totdat de speler kiest. De oorspronkelijke cooling-down blijft mogelijk; het multiplayerprotocol en de host-rematchvoorwaarden blijven ongewijzigd.
- Voorwerpen in Alkmaar, Frankrijk en Italie blijven op de verre stoeprand uitgelijnd. Hun parallaxfactor is .55 (gebouwen .32; stoep .80), in beide rijrichtingen.
- Het bestaande burgerverkeer heeft een dubbele voertuigsnelheid, inclusief wielrotatie. De camerabeweging wordt apart opgeteld. Geen nieuwe verkeerssystemen toegevoegd aan spellen waarin geen burgerverkeer bestond.
- De pauzemelding behoudt dezelfde Hervat-knop tijdens opeenvolgende HUD-updates; daardoor verdwijnt het klikdoel niet onder de aanwijzer. De bestaande trainerverbindingscontrole blijft gelden.

## Controle
Strikte TypeScript-broncontrole met globale TypeScript en tijdelijke Vite-types geslaagd. Gerichte gesimuleerde decor-, Bearcat-, BUSTED- en audiocontroles geslaagd. Regressietests toegevoegd/aangepast voor de pauzeknop, FTP-resultaat, parallax en verkeer. Volledige Vitest-suite en productiebuild niet lokaal gedraaid; deze blijven onderdeel van GitHub Actions. Chromium blokkeerde de lokale testpagina, dus echte browserinteractie, fysieke trainer en live multiplayer zijn niet geverifieerd.
