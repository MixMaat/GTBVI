-- READ ONLY. Run after install; no changes made.
with source as (
  select p.oid, p.prosecdef, pg_get_functiondef(p.oid) as def
  from pg_catalog.pg_proc p
  where p.oid = to_regprocedure('public.gtb_lobby_v1(integer,text,text,jsonb)')
)
select md5(def) as body_fingerprint,
       prosecdef as security_definer,
       has_function_privilege('authenticated',oid,'execute') as authenticated_execute,
       has_function_privilege('anon',oid,'execute') as anon_execute,
       strpos(def,'MP-05: ready build')>0 as ready_build_guard,
       strpos(def,'MP-05: start build')>0 as start_build_guard,
       strpos(def,$a$'{clientBuild}',case when$a$)>0 as build_stored_per_player,
       strpos(def,'az-female')>0 as az_female_present
from source;
