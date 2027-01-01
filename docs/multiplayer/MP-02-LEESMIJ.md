# MP-02 — gedeelde online lobby- en sessiebasis (GTBVI 2.0.1)

Pak uit in de repositoryhoofdmap. Alleen `src/services/multiplayer/online.ts` wordt vervangen; de overige vier bestanden zijn nieuw. Geen assets, UI, local.ts, speladapters, trainerlease, dependencies, versie, workflow of SQL-migraties wijzigen. Commit bijvoorbeeld `MP-02: centralize online lobby session and reject stale responses`. Push naar main, laat de bestaande GitHub Actions draaien. Gerichte test: `npx vitest run tests/multiplayer/mp02-session.test.ts tests/multiplayer/mp01-two-clients.test.ts`.

## Wat nu actief is

Alle vier online spelvarianten gebruiken SupabaseLobby. Deze gebruikt nu per kamer de gedeelde LobbySession. Mutaties worden per client en kamer in volgorde verstuurd. Tijdens een mutatie worden geen nieuwe pollreads gestart; een poll die voor een mutatie begon kan daarna geen oude toestand of foutmelding meer doorgeven. Parallelle startaanvragen worden geweigerd zolang een startaanvraag loopt. Na een fout blijft de wachtrij bruikbaar. De lobby-RPC heeft dezelfde netwerk-timeout (5 s) als de bestaande wedstrijd-RPCs. Dit is geen garantie dat een servermutatie bij timeout niet is uitgevoerd; daarom geen automatische herhaling van mutaties. De authenticatie blijft ongewijzigd.

De sessiemodule valideert de ontvangen kamer, spel, host, speler-ID's, readiness, trainer en starttijd. De snapshot geeft de laatst geaccepteerde toestand, serverNow en een afgeleide matchreferentie `game:code:startsAt`. De bestaande serverstarttijd is leidend. `started` betekent alleen dat het serverantwoord een verstreken starttijd bevat, niet dat beide spelers werkelijk fietsen. `outside` na leave is lokale sessiestatus, geen officiële wedstrijduitslag. De snapshot is intern voorbereid voor latere adapters; de speladapters gebruiken nog hun bestaande v1-contract.

## Bewust behouden / nog open

- Protocol 1 en alle RPC-namen, argumenten, bestaande auth-flow en pollinginterval blijven behouden. Geen wijziging in countdownlengte, rollen, spelregels of weerstand.
- Lokale testlobby blijft ongewijzigd. De sessiebeveiliging geldt nu voor het online transport, niet voor BroadcastChannel.
- De matchreferentie is geen nieuwe server-UUID; berichtenvolgorde is nu alleen voor lokale lobbyreads, niet voor telemetrie of meerdere clients. Nog geen terminale status, servergestuurde uitslag, gegarandeerde idempotentie of persistente identiteit.
- Serverautoriteit voor een start en remise blijft v1. De bron laat na de countdown een nieuwe start toe; de client blokkeert alleen gelijktijdige starts om bestaande rematchpaden niet onbedoeld te wijzigen.
- MP-03: token refresh, reconnect, authenticatietimeout, veilig stoppen, uitval, testen met trainers. MP-04: serverklok en berichtvolgorde over clients, Realtime. Voor een nieuw protocol/DB-contract eerst live SQL exact vaststellen en backwards compatible migratie beoordelen. Terminale uitkomst en een duurzame unieke match-ID blijven expliciet open.

## MP-01 Supabase-uitkomst (door Harold aangeleverd)

Alle vier de RPCs aanwezig, SECURITY DEFINER, afgeschermde search_path, anon execute false, authenticated execute true. Vier tabellen: RLS aan, geen directe lees- of schrijfrechten voor anon/authenticated, geen policies gevonden. Dit bevestigt de basisafscherming, niet de interne veiligheid van de functies. De live lobby en kluis bevatten `vault-versus`.

| RPC | Live definitie-fingerprint | Te vergelijken bron |
|---|---|---|
| gtb_lobby_v1 | 6d86640105bd58c30976f7e08807dcc4 | supabase/gtb_lobby_vault_upgrade.sql |
| gtb_vault_coop_v1 | 338ce6a69d9d465fba99ed6c826e7a2a | supabase/gtb_vault_versus_upgrade.sql |
| gtb_sprint_match_v1 | edc0da5adb80af35b2ce991ccdc0889f | supabase/gtb_sprint_match_v1.sql |
| gtb_chase_v1 | 5df0d00b724279731e0f95761a38a878 | supabase/gtb_chase_v1.sql |

De namen en spelvariantindicator zijn consistent met de upgradebestanden. MD5 van `pg_get_functiondef` is niet rechtstreeks vergelijkbaar met een MD5 van het SQL-bestand (DDL, whitespace en PostgreSQL-reconstructie verschillen). Exacte inhoudsgelijkheid is niet vastgesteld. Het bijgevoegde **optionele** leesbestand geeft de vier function definitions voor vergelijking, geen migratie. Geen live wijzigingen nodig om deze patch te installeren. Geen sleutels of persoonsgegevens delen; inspecteer eventuele aangepaste definities voor het delen.

## Teststatus en vrijgave

- MP-01 CI groen volgens gebruiker.
- Publieke main-bron `package.json` (2.0.1), `lobby.ts`, `online.ts`, `protocol.ts`, `lobby-screen.ts`, `online.test.ts`, `tsconfig.json`, SQL-upgradebestanden gericht gecontroleerd via GitHub-webweergave. Exacte commit-hash en raw Git-download niet beschikbaar (DNS). `online.ts` handmatig overgenomen uit leesbare bron; auth en drie spel-RPCs inhoudelijk behouden.
- 12 nieuwe scenario's + 6 bestaande MP-01 scenario's lokaal uitgevoerd: 18/18 geslaagd in Node 22 `node:test`. Tijdelijke harness met nieuwe productiecode, overgenomen bestaande lobbyreducer, protocolconstante en getypeerde stubs voor de drie speladapters/import.meta.env. Runnerimport en JS-importextensies alleen in harness aangepast. Strikte TypeScript 5.8.3-controle van dezelfde harness geslaagd. Geen Vitest-run of volledige repo-typecheck/production build lokaal uitgevoerd. GitHub controleert de echte code.
- Live Supabase, 2 browsers, trainers, Realtime, latency en officiële wedstrijduitslagen niet getest. Test na CI bij voorkeur met twee browserprofielen en simulatoren: alle vier spellen aanmaken, join, gereed, start, terug; bij Vluchten ook rematch. Bevestig dat een nieuwe start niet terugvalt op een oude countdown. Gebruik fysieke trainers pas na passende veiligheidscontrole.
- Geen claim over prestatiewinst. De nieuwe time-out beperkt een hangende fetch, niet een hangende login/tokenprovider of serveruitvoering.

## Bestanden

- `src/services/multiplayer/session.ts` nieuw
- `src/services/multiplayer/online.ts` gewijzigd
- `tests/multiplayer/mp02-session.test.ts` nieuw
- `docs/multiplayer/MP-02-supabase-readonly.sql` nieuw, optioneel
- `docs/multiplayer/MP-02-LEESMIJ.md` nieuw (dit statusdocument, vervangt Reviewstudio niet)
