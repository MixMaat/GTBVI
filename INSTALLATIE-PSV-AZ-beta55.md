# GTBVI 2.0.0-beta.55 - PSV, AZ en Playbook

Uitgangspunt: GTBVI-main.zip (2.0.0-beta.54). De aangeleverde Holland-patch is al opgenomen in deze repository, op een verschil in holland-layout.json na. Deze correctie behoudt de layout uit de actuele repository en verandert geen Holland-omgeving.

## Installatie

1. Pak de ZIP uit in de hoofdmap van de repository en kies bestaande bestanden vervangen/overschrijven. De ZIP bevat alleen nieuwe en gewijzigde bestanden.
2. Controleer in het bijzonder dat `src/assets/sprites/cyclist-psv-male-pedals.webp` wordt overschreven (niet als tweede bestand met bijvoorbeeld `(1)` in de naam wordt opgeslagen). De patch bevat de nieuwe PSV-sheet uit de aangeleverde PSV-AZ-ZIP byte voor byte onder het reeds gebruikte pad.
3. Commit en push naar `main`; laat GitHub Actions de gebruikelijke tests, typecheck en build uitvoeren. Sluit na publicatie alle gamevensters en start de game opnieuw; ververs indien nodig. Geen gegevens of profielen wissen.
4. Alleen voor online multiplayer: voer de bijgewerkte `supabase/gtb_lobby_vault_upgrade.sql` uit in de Supabase SQL Editor (bij voorkeur buiten actieve wedstrijden). Dit is de meest volledige lobbydefinitie voor Sprint 8, Vluchten en beide kluismodi. Het bestand `supabase/gtb_lobby_v1.sql` is ook aangepast voor een consistente basisinstallatie, maar hoeft niet opnieuw te worden uitgevoerd en mag de vault-upgrade niet vervangen. Zonder deze update kan de online lobby het AZ-personage terugzetten naar de standaardweergave bij de andere speler. Geen andere servermigratie nodig.

## Wijzigingen

- Bestaande mannelijke PSV-spritesheet vervangen; profiel-ID `psv-male` en verwijzingen blijven behouden. De afzonderlijke PSV-wielrenster blijft ongewijzigd: daarvoor is geen vervangende afbeelding aangeleverd.
- Nieuwe AZ-wielrenster (`az-female`) in profielkeuze, profielminiatuur, spelrenderers en lokale/online lobbyvalidatie. Twaalf selecteerbare personages. Beide aangeleverde sheets zijn 1536 x 768 RGBA, 4 x 2 frames van 384 x 384. Geen nieuwe animaties of wijziging aan de bestaande animatie-engine.
- Playbook: de drie nieuwste trainingspreviews hadden een andere CSS-klasse dan de vier bestaande previews. Alle zeven gebruiken nu dezelfde klasse en een gelijk 16:9-kader, met twee kolommen op scherm en een compactere vierkolomsindeling bij afdrukken. De profielbeschrijving is bijgewerkt.
- Reviewstudio en regressietests bijgewerkt. Geen wijziging in spelregels, spelbalans, trainerbesturing, routevoorkeuren of bestaande profiel-ID's.

## Controle

- Gecontroleerd: de twee assets zijn identiek aan de aangeleverde bestanden; de nieuwe PSV-sheet verschilt van de oude. De bronverwijzingen en toegestane ID's zijn nagegaan.
- De trainingssectie is met de daadwerkelijke afbeeldingen (voor de lokale rendercontrole ingebed) in Chromium gecontroleerd op 390, 738, 844 en 1280 px breedte. Alle zeven afbeeldingen laden en hebben gelijke 16:9-kaders. Ook de afdruk-layout van deze sectie is op overlap met de voetregel gecontroleerd. De live pagina is niet geopend.
- Volledige CI-tests en productiebuild niet lokaal uitgevoerd; de npm-cache bevatte niet alle vereiste pakketten. Toegevoegde tests worden door GitHub Actions uitgevoerd.
- Praktisch na publicatie: open een bestaand PSV-profiel, controleer de animatie tijdens een rit; maak of wijzig een profiel naar AZ-wielrenster en heropen het; test Sprint 8 en een training; open het Playbook op telefoon en desktop. Test na de SQL-update met twee online spelers of beide hun gekozen personage zien. Geen fysieke smarttrainer- of online Supabase-test uitgevoerd.
