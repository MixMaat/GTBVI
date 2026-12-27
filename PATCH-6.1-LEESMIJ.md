# GTBVI patch 6.1

Uitpakken over de repository met patch 6. Geen wijzigingen aan spelregels, vormgeving of multiplayer.

- src/app.ts: vaste data-game-id op de reguliere speltegels.
- tests/unit/app.test.ts: DEMO selecteren op ID, niet op positie.
- tests/ui/ftp-afronding.test.ts en ftp-test-app.test.ts: FTP selecteren op ID.
- tests/ui/shell-beleid.test.ts: spel selecteren op ID, met expliciete controle op aanwezigheid.

Alle bestaande functionele assertions blijven behouden. De 16 gemelde fouten worden hiermee bij hun vermoedelijke oorzaak aangepakt. De waarschuwing over Node EventEmitter-listeners is niet opgelost: geen expliciete process.on/unhandledRejection-registraties gevonden in src/tests; reproduceer eerst met werkende dependencies. Verhoog de listenerlimiet niet als workaround.

Validatie lokaal geblokkeerd: npm ci --offline mist xmlchars; online installatie niet voltooid. Vitest en TypeScript-types ontbreken. Voer in GitHub Actions of lokaal uit:

    npm ci
    npm test
    npm run typecheck
    npm run build

Pas na een groene run is de patch bevestigd. Geen versiebumps of wijzigingen aan dependencies.
