-- MP-01: ONLY read metadata, no data rows, no credentials, no migrations.
-- Optional: run in Supabase SQL Editor and return results (three result sets).
-- 1. Which versions/definitions of the expected RPCs are installed?
select p.oid::regprocedure::text as rpc,
       p.prosecdef as security_definer,
       p.proconfig as settings,
       has_function_privilege('anon',p.oid,'EXECUTE') as anon_execute,
       has_function_privilege('authenticated',p.oid,'EXECUTE') as authenticated_execute,
       md5(pg_get_functiondef(p.oid)) as definition_fingerprint,
       case when p.proname='gtb_lobby_v1' then
         position('vault-versus' in pg_get_functiondef(p.oid)) > 0
       when p.proname='gtb_vault_coop_v1' then
         position('vault-versus' in pg_get_functiondef(p.oid)) > 0
       end as mentions_vault_versus
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.proname in
 ('gtb_lobby_v1','gtb_sprint_match_v1','gtb_vault_coop_v1','gtb_chase_v1')
order by 1;

-- 2. RLS and direct grants for the four existing tables.
select c.relname as table_name,c.relrowsecurity as rls_enabled,
       has_table_privilege('anon',c.oid,'SELECT') as anon_read,
       has_table_privilege('anon',c.oid,'INSERT,UPDATE,DELETE') as anon_any_write,
       has_table_privilege('authenticated',c.oid,'SELECT') as authenticated_read,
       has_table_privilege('authenticated',c.oid,'INSERT,UPDATE,DELETE') as authenticated_any_write
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relkind in ('r','p') and c.relname in
 ('gtbvi_lobby_v1_rooms','gtbvi_sprint_samples_v1','gtbvi_vault_coop_v1','gtbvi_chase_v1')
order by 1;

-- 3. Policy inventory; no personal records returned.
select tablename,policyname,roles,cmd,qual,with_check
from pg_policies where schemaname='public' and tablename in
 ('gtbvi_lobby_v1_rooms','gtbvi_sprint_samples_v1','gtbvi_vault_coop_v1','gtbvi_chase_v1')
order by tablename,policyname;
