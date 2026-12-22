# GitHub Actions: automatisch testen en publiceren

## Gedrag

- Bij iedere push naar `main`: tests, TypeScript-controle en productiebuild; bij succes automatisch publiceren.
- Bij iedere pull request naar `main`: tests, TypeScript-controle en productiebuild; nooit publiceren.
- Bij handmatige `workflow_dispatch` op `main`: dezelfde controles en daarna publiceren.
- Als een controle faalt, wordt de deployjob overgeslagen.

## Benodigde repositoryvariabelen

Onder Settings > Secrets and variables > Actions > Variables:

- `VITE_GTB_SUPABASE_URL`
- `VITE_GTB_SUPABASE_KEY`

Gebruik voor de tweede variabele uitsluitend de Supabase Publishable key of anon public key. Gebruik nooit een service-role- of Secret key in de frontend.

## Installatie

Vervang `.github/workflows/pages.yml` door het bestand in deze patch. Commit naar `main`. Daarna start GitHub Actions automatisch.

## Opmerking

De workflow voert `npm test`, `npm run typecheck` en `npm run build` uit. Het buildscript voert volgens de huidige `package.json` ook contractvalidatie en TypeScript-controle uit. Een deel van de controles wordt daardoor bewust nogmaals uitgevoerd; dit is veilig, maar kan wat extra CI-tijd kosten.
