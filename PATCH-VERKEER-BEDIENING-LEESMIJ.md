# GTBVI 2.0.1 - Verkeer en bediening

## Installatie

Deze patch is gebaseerd op de gericht geraadpleegde main-branch van MixMaat/GTBVI (packageversie 2.0.1). De volledige actuele bronbestanden konden niet als bestanden worden gedownload naar de patchomgeving. Om lokale bronbestanden niet blind te overschrijven, bevat de ZIP een gecontroleerde bronpatcher in plaats van volledige vervangende bestanden.

1. Pak de ZIP uit in de hoofdmap van GTBVI (de map met package.json). Maak bij voorkeur eerst een commit of reservekopie van je huidige werk.
2. Open PowerShell in die map en voer uit:

   ```powershell
   node scripts/apply-traffic-ui.mjs --check
   node scripts/apply-traffic-ui.mjs
   ```

   Bij een ontbrekend of niet-uniek bronanker stopt de patcher voor het wijzigen van bestaande bronbestanden. Voer de tweede opdracht alleen uit als de controle succesvol is.
3. Controleer `git diff` en `git status`. Desgewenst `npm run typecheck`, `npm run validate` en `npm run dev`. De nieuwe contracttest kan ook afzonderlijk met `npx vitest run tests/contract/traffic-ui.test.ts` worden uitgevoerd.
4. Commit en push zoals gebruikelijk. Geen bestanden hoeven verwijderd of hernoemd te worden; het versienummer blijft 2.0.1. Geen nieuwe dependencies of wijzigingen aan workflows.

## Inhoud

- Bestaand tegemoetkomend verkeer behouden in Vluchten, Speed, Achtervolging en Most Wanted FTP Survival/FTP-test.
- Verkeer toegevoegd aan Sprint 8, Eigen Route en de bestaande multiplayerweergaven van Sprint 8 en Vluchten. De rijrichting volgt de bestaande afspraken: rechts voor tegemoetkomend verkeer in Sprint 8, links in de andere wegspellen. De bestaande verkeerslimiet en verkeerscadans blijven behouden.
- Op wegen wordt ongeveer iedere twaalfde verkeersauto een politieauto of Bearcat; iedere 48e is een Bearcat. Zwaailichten wisselen tussen aan en uit. Dit verkeer is uitsluitend visueel en heeft geen gevolgen voor achtervolgingen, sterren, score of trainerbesturing.
- Geen nieuw wegverkeer in stationaire spellen. De bestaande uitzonderingen voor gesloten arena's worden niet opgeheven. Nieuw verkeer wordt niet getekend in het Colosseum, Roubaix, Philips Stadion en AZ Stadion.
- Vergroot schakelknoppen eerst, radio-/fullscreenknoppen daarna en dialoogvensters daarna. De bestaande acties blijven behouden. De laatste twee verschillende dialoogregels blijven zichtbaar, de nieuwste krijgt nadruk. Sprint 8 gebruikt zijn bestaande geschiedenis. De CSS beoogt letterboxing en onbenutte ruimte te beperken zonder de beeldverhouding of canvasbuffer te veranderen.

## Controle

De installer is syntactisch gecontroleerd met Node. De controlemodus, installatie, stop bij ontbrekend anker en bescherming tegen dubbel installeren zijn getest op een gesimuleerde bronfixture (met de volledige geraadpleegde verkeersmodule). De nieuwe verkeers- en dialooghelpers en aangepaste verkeersmodule zijn afzonderlijk gecompileerd met TypeScript en getest met gesimuleerde renderer/DOM: 96 verkeersspawns, zwaailichtvarianten, coasting zonder mutatie, spiegelen, arenafilter, twee unieke dialoogregels en reset.

De volledige repository, integrale productiebuild, Vitest-suite, werkelijke browserlayout en smarttrainer/multiplayer in de praktijk zijn niet getest in deze omgeving. De meegeleverde Vitest-contracttest is niet lokaal in Vitest uitgevoerd.

Praktische controle na installatie: Sprint 8 en Vluchten in liggende en staande schermstand; daarna Speed, Achtervolging, Eigen Route en FTP-test. Controleer richting en wielrotatie, de zichtbaarheid van de knoppen, twee opeenvolgende dialoogregels, pauzeren/hervatten, en een gesloten arena. Controleer vervolgens beide multiplayerweergaven indien in gebruik. Voor de politievarianten kan een langere rit nodig zijn door de bestaande variabele spawnintervallen.
