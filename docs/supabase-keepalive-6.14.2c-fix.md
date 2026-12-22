# GTBVI patch 6.14.2c-fix — Supabase Keep Alive

## Wijzigingen

- Verwijdert de willekeurige wachttijd van maximaal tien minuten. De databasecontrole start direct nadat de runner en configuratie gereed zijn.
- Behoudt de drie dagelijkse cronmomenten en handmatige `workflow_dispatch`.
- Behoudt de eigen concurrency-groep `gtbvi-supabase-keepalive` met `cancel-in-progress: false`. De keep-alive-run wordt daardoor niet vervangen door een volgende keep-alive-run en deelt geen concurrency-groep met de Pages-deployworkflow.
- Behoudt de beperkte RPC-aanroep, responsvalidatie en maximaal drie curl-retries.

## Bestand

- `.github/workflows/supabase-keepalive.yml` — vervangen.

## Installatie

Vervang het bestaande workflowbestand op exact hetzelfde pad en commit naar `main`. De SQL-functie en GitHub Variables hoeven niet opnieuw aangemaakt te worden.

## Verwacht gedrag

Elke geplande uitvoering voert de RPC direct uit. De run eindigt na de query of na een fout; hij blijft niet doorlopend draaien. De geplande tijden blijven 06:17, 14:37 en 22:07 UTC. GitHub kan geplande workflows nog steeds vertragen of overslaan.

## Teststatus

Statisch gecontroleerd: de willekeurige `sleep`-stap is verwijderd; de afzonderlijke concurrency-groep en `cancel-in-progress: false` zijn behouden; de bestaande RPC-URL, headers, retries en JSON-validatie zijn ongewijzigd. De workflow is niet live uitgevoerd en de Supabase RPC is niet vanuit deze patch getest.
