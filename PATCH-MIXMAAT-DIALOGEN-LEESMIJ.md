# GTBVI – Mixmaat Studio en dynamische dialogen

Deze patch is gebaseerd op de aangeleverde GTBVI-main.zip (27 december 2026). Pak de ZIP uit in de hoofdmap van de repository en overschrijf de bestaande bestanden. De patch bevat uitsluitend nieuwe en gewijzigde bestanden. Geen Supabase-migratie of nieuwe npm-dependency vereist.

## Wijzigingen
- Hoofdmenu: Mixmaat Studio, behoud bestaande GTBVI Studio en toevoeging Ontdek meer spellen met origineel aangeleverd webp-icoon. Opent https://mixmaat.vercel.app/ in nieuw tabblad.
- Dynamische tekst op basis van echte spelstatus in Sprint 8, Vluchten, Speed, Achtervolging, FTP Ramp Test, Eigen Route, Training en alle drie solo-kluizen. Bestaande online Sprint 8, Vluchten en Kluis Co-op/1v1 hebben ook aanvullende lokale meldingen. Dit is geen nieuwe multiplayerchat of implementatie van ontbrekende online spelmodi.
- Gewone feedback is gedoseerd; waar mogelijk gaan fasewisselingen, waarschuwingen en gebeurtenissen voor. Bestaande spelmechanismen, scores, trainerinstellingen en beloningen zijn niet bewust aangepast.
- Reviewstudio: nieuwe versie op basis van de in de repository aanwezige 6.31, met een aanvullend tabblad en behoud van bestaande import/export. Geen los A5-reviewdocument meegeleverd in de bronbestanden.

## Verificatie
- 7 nieuwe dialoog-smoketests geslaagd (`node tests/mixmaat-dialogue-smoke.cjs`).
- 14 bestaande A5-smoketests geslaagd (`node tests/a5-smoke.cjs`).
- Strikte src-typecontrole geslaagd met globale TypeScript 5.8.3 en tijdelijke minimale Vite-typedeclaraties buiten de patch.
- JavaScript-syntax van de aangepaste Reviewstudio gecontroleerd.
- Volledige `npm test`, `npm run build`, browser/PWA, online multiplayer en fysieke smarttrainer niet geverifieerd. `npm ci` kon de benodigde pakketten niet installeren in de huidige omgeving. Voer na uitpakken lokaal of via GitHub Actions de standaard test/build uit.
