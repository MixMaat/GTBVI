# MP-01 — audit en testbasis (GTBVI 2.0.1)

Pak deze ZIP uit in de repositoryhoofdmap. De patch is volledig additief: drie documentatiebestanden en één testbestand. Geen bestanden verwijderen, geen nieuwe dependencies installeren, geen versie verhogen. Er wordt geen bestaande code, workflow, asset of SQL-migratie vervangen.

## Bestanden

- `tests/multiplayer/mp01-two-clients.test.ts` — zes extra Vitest-scenario's met twee onafhankelijke `SupabaseLobby`-clients en een gedeelde RPC-testdouble op basis van de bestaande lokale reducer. De testdouble is geen PostgreSQL-backend en test geen live beveiliging, spelrendering of trainerhardware.
- `docs/review/GTBVI-MP-01.html` — zelfstandig, offline leesbaar addendum bij de bestaande Reviewstudio, met bevindingen, testmatrix, prioriteiten en scope MP-02. Open dit HTML-bestand lokaal. De bestaande Reviewstudio en zijn opgeslagen beoordelingen blijven intact; de aanvulling is nog niet als tab geïntegreerd.
- `docs/multiplayer/MP-01-supabase-readonly.sql` — optionele metadata-inventaris voor het bestaande Supabase-project. **Geen migratie.** Alleen SELECT-statements, geen persoonsgegevens of sleutels. Open in Supabase SQL Editor en voer uit; deel de drie resultaten om de live functies, grants en RLS te kunnen beoordelen. De fingerprint en tekstindicator zijn indicatief, niet voldoende als volledige inhoudelijke gelijkheidscontrole. Bij ontbrekende of afwijkende functies eerst onderzoeken, niet blind oude migraties opnieuw draaien.
- Dit bestand.

## CI

Commit bijvoorbeeld `MP-01: audit multiplayer and add two-client baseline tests` en push naar main. De bestaande Vitest-config neemt het nieuwe bestand automatisch mee (`tests/**/*.test.ts`). De bestaande Pages-workflow draait npm test, typecheck en productiebuild. Gerichte lokale optie (na npm ci): `npx vitest run tests/multiplayer/mp01-two-clients.test.ts`.

## Uitgevoerd / niet uitgevoerd

- Publieke main-bronbestanden en bestaande multiplayer-audit gericht bekeken; packageversie 2.0.1. Git-clone mislukte door DNS en de exacte commit kon niet worden vastgesteld. Geen volledige repo, volledige testinventaris of complete Reviewstudio-reconstructie.
- Nieuwe zes scenario's lokaal uitgevoerd: 6 geslaagd via Node 22 `node:test`, met de Vitest-runnerimport tijdelijk vervangen en de gecontroleerde reducer, transportklasse en protocolconstante handmatig overgenomen in een tijdelijke harness (niet in de patch). TypeScript-controle van dezelfde harness met de strikte projectopties geslaagd. Dit is geen uitvoering van Vitest of typecheck van de echte repository. GitHub controleert de daadwerkelijke bron.
- Niet uitgevoerd: Vitest-suite, productiebuild, echte browser- en multiplayerwedstrijden, netwerkmeting, fysieke trainertests, uitvoering SQL in Supabase. Het SQL-bestand is alleen op leesoperaties beoordeeld.

Volgende stap: MP-02, nadat de CI-uitkomst en bij voorkeur de live metadata bekend zijn. Geen backendwijzigingen in MP-01.
