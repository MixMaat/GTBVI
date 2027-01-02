-- Expected after install: variant=dynamic; baseline_match, security_definer,
-- authenticated_execute, mp05_build_guards and dynamic_installed=true; anon_execute=false.
-- READ ONLY. Function must match the verified MP-05 baseline, except for the rider rule.
with anchors as (
  select $a$case when p_command->>'rider' in ('player','maya','axel','dante','kai','luna','sofia','victor','fugitive','psv-male','psv-female') then p_command->>'rider' else 'player' end$a$::text as old_anchor,
         $a$case when p_command->>'rider' in ('player','maya','axel','dante','kai','luna','sofia','victor','fugitive','psv-male','psv-female','az-female') then p_command->>'rider' else 'player' end$a$::text as hotfix_anchor,
         $a$case when jsonb_typeof(p_command->'rider')='string' and length(p_command->>'rider') between 1 and 48 and (p_command->>'rider') collate pg_catalog."C" ~ '^[a-z][a-z0-9]*(-[a-z0-9]+)*$' and (p_command->>'rider') collate pg_catalog."C" !~ '[^a-z0-9-]' then p_command->>'rider' else 'player' end$a$::text as dynamic_anchor
), source as (
  select p.oid, p.prosecdef, pg_get_functiondef(p.oid) as def, a.*
  from anchors a left join pg_catalog.pg_proc p on p.oid=to_regprocedure('public.gtb_lobby_v1(integer,text,text,jsonb)')
), counted as (
  select *, (length(def)-length(replace(def,old_anchor,'')))/length(old_anchor) as old_count,
         (length(def)-length(replace(def,hotfix_anchor,'')))/length(hotfix_anchor) as hotfix_count,
         (length(def)-length(replace(def,dynamic_anchor,'')))/length(dynamic_anchor) as dynamic_count
  from source
), classified as (
  select *, case
    when old_count=1 and hotfix_count=0 and dynamic_count=0 then 'mp05-11'
    when old_count=0 and hotfix_count=1 and dynamic_count=0 then 'hotfix-12'
    when old_count=0 and hotfix_count=0 and dynamic_count=1 then 'dynamic'
    else 'unknown' end as variant,
    case when old_count=0 and hotfix_count=1 and dynamic_count=0 then replace(def,hotfix_anchor,old_anchor)
         when old_count=0 and hotfix_count=0 and dynamic_count=1 then replace(def,dynamic_anchor,old_anchor)
         when old_count=1 and hotfix_count=0 and dynamic_count=0 then def end as normalized
  from counted
)
select md5(def) as body_fingerprint, variant,
       coalesce(md5(normalized)='52fa77f29bd2fb5fcc97c7f356d2a868',false) as baseline_match,
       coalesce(prosecdef,false) as security_definer,
       coalesce(has_function_privilege('authenticated',oid,'execute'),false) as authenticated_execute,
       coalesce(has_function_privilege('anon',oid,'execute'),false) as anon_execute,
       coalesce(strpos(def, 'MP-05: ready build')>0 and strpos(def, 'MP-05: start build')>0 and strpos(def, $a$'{clientBuild}',case when$a$)>0,false) as mp05_build_guards,
       old_count, hotfix_count, dynamic_count,
       variant='dynamic' and coalesce(md5(normalized)='52fa77f29bd2fb5fcc97c7f356d2a868',false) as dynamic_installed
from classified;
