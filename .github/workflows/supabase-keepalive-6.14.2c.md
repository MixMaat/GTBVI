# GTBVI patch 6.14.2c - Supabase Keep Alive

## Doel

Een kleine, geplande databasequery uitvoeren om regelmatig activiteit in het GTBVI Supabase-project te genereren. Dit is geen garantie dat Supabase een Free-project nooit pauzeert; Supabase bepaalt zelf welke activiteit voldoende is en GitHub Actions-planningen kunnen vertraagd worden of uitvallen.

## Bestanden

- `.github/workflows/supabase-keepalive.yml` (nieuw): drie geplande controles per dag en handmatige start.
- `supabase/gtb_keepalive_v1.sql` (nieuw): veilige RPC-functie die alleen een timestamp teruggeeft en geen bestaande gegevens leest of wijzigt.

## Eenmalige installatie

1. Open het bestaande GTBVI Supabase-project.
2. Open SQL Editor.
3. Voer de volledige inhoud van `supabase/gtb_keepalive_v1.sql` eenmalig uit.
4. Commit de workflow naar `main` op GitHub.
5. Open GitHub Actions en controleer of `GTBVI - Supabase keep alive` zichtbaar is.
6. Start de workflow eenmalig handmatig via **Run workflow** om de configuratie te controleren.

De workflow gebruikt de bestaande GitHub Actions Repository Variables:

- `VITE_GTB_SUPABASE_URL`
- `VITE_GTB_SUPABASE_KEY` (Publishable key)

Er is geen `service_role`- of Secret key nodig. De publishable key is bedoeld voor client-side gebruik; de functie geeft uitsluitend een niet-gevoelige status en tijdstempel terug.

## Schema en planning

GitHub plant controles op 06:17, 14:37 en 22:07 UTC. Elke run voegt maximaal tien minuten willekeurige vertraging toe. Dit zijn geplande startmomenten, geen gegarandeerde uitvoertijden.

De workflow voert een POST uit naar `rpc/gtbvi_keepalive_v1`, controleert de JSON-respons en probeert tijdelijke netwerkfouten maximaal drie keer opnieuw.

## Kosten en beperkingen

- De workflow voert drie korte runs per dag uit en gebruikt GitHub Actions-minuten.
- De query genereert geringe databaseactiviteit en wijzigt geen data.
- Dit omzeilt geen Supabase-beleid en biedt geen garantie tegen automatische pauzering.
- GitHub kan geplande workflows vertragen; geplande workflows in inactieve repositories kunnen door GitHub automatisch worden uitgeschakeld.
- Controleer de actuele Supabase Free-planvoorwaarden en GitHub Actions-limieten.

## Teststatus

Bronbestanden en workflow zijn statisch gecontroleerd op consistentie. De SQL is niet in het Supabase-project uitgevoerd en de GitHub Actions-workflow is niet live gestart. Na installatie moet de eerste handmatige run groen eindigen voordat op de planning wordt vertrouwd.
