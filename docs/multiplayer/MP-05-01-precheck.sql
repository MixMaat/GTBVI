-- READ ONLY. Run in Supabase SQL Editor before installation. No active matches
-- should be open during rollout. The migration itself repeats the anchor checks.
with source as (
  select p.oid, p.prosecdef, pg_get_functiondef(p.oid) as def
  from pg_catalog.pg_proc p
  where p.oid = to_regprocedure('public.gtb_lobby_v1(integer,text,text,jsonb)')
)
select md5(def) as body_fingerprint,
       prosecdef as security_definer,
       has_function_privilege('authenticated',oid,'execute') as authenticated_execute,
       has_function_privilege('anon',oid,'execute') as anon_execute,
       strpos(def, $a$if jsonb_typeof(p_command->'ready') is distinct from 'boolean'$a$)>0 as ready_anchor,
       strpos(def, $a$jsonb_set(x,'{ready}',p_command->'ready')$a$)>0 as ready_write_anchor,
       strpos(def, $a$if r->>'host'<>uid or jsonb_array_length(players)<>2$a$)>0 as start_anchor,
       strpos(def, 'az-female')>0 as az_female_present,
       strpos(def, 'MP-05: ready build')>0 as already_installed
from source;
