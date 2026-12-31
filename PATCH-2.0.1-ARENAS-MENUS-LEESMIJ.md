# GTBVI 2.0.1 - arena's en menu-navigatie

Aanvullende patch bovenop 2.0.1, inclusief de eerder geinstalleerde radiofix en CI-testfix. Uitpakken in de hoofdmap van de repository en bestaande bestanden overschrijven. Versie blijft 2.0.1; geen nieuwe dependencies of databasewijzigingen.

- Colosseum en Wielerbaan Roubaix zijn toegevoegd aan Speed, Achtervolging, Eigen Route en Most Wanted FTP Survival. Sprint 8 behoudt deze locaties. Vluchten en de trainingslocaties blijven ongewijzigd.
- De vier extra keuzemenu's tonen stille previews uit de echte arena-lagen. Fietsers rijden naar rechts, het decor naar links. Sprint 8 houdt de oorspronkelijke richting en publiekslagen. Geen burgerverkeer op het zand of de wielerbaan; eventuele politie en tegenstanders blijven zichtbaar. De verkeersinstellingen elders blijven hetzelfde.
- Routevoorkeuren worden ook in de online/offline Studio (kaart en profiel) en route-JSON behouden.
- Terug staat na de inhoud en de overige acties in de routekiezer, routedetails (ook verwijderen), routeprofieleditor, ritgeschiedenis en trainingsdetails. De overige menu's hadden de knop al onderaan; actieve ritknoppen worden niet verplaatst.
- Playbook en Reviewstudio zijn gebaseerd op de laatste radiofix en bijgewerkt. De twee eerder gecorrigeerde CI-tests worden niet overschreven.

## Controle
- Strikte TypeScript-broncontrole met globale TypeScript en tijdelijke Vite-types geslaagd.
- Afzonderlijke lokale Node-assertieharness: 7 spelkeuzelijsten en voorkeuren, 10 arena-rendercombinaties, 2 route-JSON round trips, 21 spritecontroles (gemockte renderer) geslaagd.
- Nieuwe previews gerenderd uit bestaande lagen; geen nieuwe game-art vereist.
- Bestaande Vitest-verwachtingen bijgewerkt; extra checks voor menuvolgorde en afwezigheid van burgerverkeer toegevoegd. Volledige npm test / productiebuild niet lokaal uitgevoerd (dependencies ontbreken). Browsernavigatie naar de testpagina werd geblokkeerd door de omgeving; visuele gameweergave en klikgedrag moeten nog worden gecontroleerd. Fysieke trainer en multiplayer niet getest.
