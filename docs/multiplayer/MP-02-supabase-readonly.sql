-- MP-02: optional read-only check for the four existing RPC definitions.
-- No player records, no table data, no changes to functions or permissions.
-- Review definitions for any custom secrets before sharing the export.
select p.oid::regprocedure::text as rpc,
       md5(pg_get_functiondef(p.oid)) as definition_fingerprint,
       md5(p.prosrc) as body_fingerprint,
       pg_get_functiondef(p.oid) as installed_definition
from pg_proc p
join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.proname in
  ('gtb_lobby_v1','gtb_sprint_match_v1','gtb_vault_coop_v1','gtb_chase_v1')
order by 1;
