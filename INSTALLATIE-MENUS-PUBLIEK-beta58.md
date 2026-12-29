# GTBVI 2.0.0-beta.58 – menu's, publiek en omgevingen

Uitgangspunt: beta.57. Pak de ZIP uit in de hoofdmap van de repository en overschrijf bestaande bestanden. Commit en push naar GitHub. Geen Supabase-migratie nodig.

## Wijzigingen
- Publiek uitsluitend bij Sprint 8 (solo en multiplayer): PSV bij Eindhoven en Philips Stadion, AZ bij Alkmaar en AZ Stadion, neutraal bij Vice City, Ocean Drive, Suburbia en Holland. Andere rijdende spellen tonen geen supporterslaag; de reguliere marktfiguren in Alkmaar blijven deel van de omgeving.
- Speed en Achtervolging hebben acht omgevingen, inclusief Eindhoven, Philips Stadion, Holland, Alkmaar en AZ Stadion. De overige aantallen: Sprint 8, Eigen Route en FTP-test acht, Vluchten zes, Trainingen acht. Bestaande bewegingsrichtingen, parallaxfactoren en onafhankelijke voorkeuren blijven behouden.
- Previews van de stadions en Alkmaar zijn afgestemd op het wel/niet tonen van publiek.
- Trainingen: één keuze met previewtegels in het startscherm van de gekozen eigen training of Rival-training. Een opgeslagen voorkeursomgeving wordt voorgeselecteerd; bij Eigen uitzicht is de lokale fotokeuze beschikbaar. Zoek- en filterkeuzes blijven bestaan. Terug staat onder Spelregels in de trainingsbibliotheek.
- Adaptieve menu's: consistente typografie, tussenruimte, knoppen, scroll en kaartindeling. Kluisvermogen, -cadans en -combinatie volgen dezelfde vormgeving als Sprint 8 en Vluchten, zonder achtergrondkeuze. Geen wijziging in spelregels, spelbalans, trainerbesturing of beloningen.
- Playbook en Reviewstudio bijgewerkt, regressietests aangepast en uitgebreid.

## Controle
- Strikte TypeScript-broncodecontrole met tijdelijke Vite-typedeclaraties geslaagd.
- 46 gerichte renderercombinaties met gesimuleerde afbeeldingslading: aantallen, bewegingsrichting en juiste publiekslaag; geslaagd.
- 30 statische Chromium-layoutcontroles met representatieve menu-markup en daadwerkelijke CSS op vijf schermformaten; geslaagd. Dit is geen volledige browserintegratietest.
- Volledige Vitest-suite en productiebuild niet lokaal uitgevoerd vanwege ontbrekende npm-afhankelijkheden. Live browsertest van de app was geblokkeerd door de testomgeving. Laat de CI draaien en controleer daarna praktisch de menu's, trainingskeuze en achtergronden op telefoon en desktop. Smarttrainer en online sessies niet praktisch getest.
