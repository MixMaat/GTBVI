# GTBVI 6.21e3 / 2.0.0-beta.38
Pak de ZIP uit over de hoofdmap van de repository (main), met behoud van mappenstructuur. Commit de gewijzigde bestanden. Voer lokaal `npm ci`, `npm run typecheck`, `npm test` en `npm run build` uit voordat je publiceert. Geen SQL of nieuwe assets nodig.

- Vermogen en Combinatie: G 1-24, start G 12, bestaande SIM-offset 0,35 procentpunt per versnelling, verzending maximaal eenmaal per seconde. Cadans blijft ERG.
- Compactere landscape-indeling, grotere bestaande kluisiconen en neonselectie. De drie alternatieven en de knop voor hetzelfde niveau blijven behouden.
- Alarmen op basis van het bestaande drie-seconden-gemiddelde: eerst 2 seconden boven de zone, daarna telkens 5 seconden boven de zone; onder de bovengrens reset de wachttijd. Alarm 1: -5 s; alarm 2: -10 s; alarm 3: sluiten. Geld blijft behouden. Gedeeld vermogensmodel geldt ook voor Combinatie.

Controle: afzonderlijke TypeScript-compilatie van de modellen met globale tsc 5.8.3 en Node-asserties voor alarmopvolging in Vermogen/Combinatie, tijdstraf, behoud buit en laag vermogen geslaagd. Volledige dependency-installatie niet gelukt (offline cache mist xmlchars; online poging timeout). Volledige typecheck, Vitest en productiebuild niet bevestigd. Geen browser- of fysieke trainerproef uitgevoerd. Test op telefoon in landscape en op KICKR voor publicatie; controleer ook herstelkeuze en muziekbediening.
