-- MP-04a: optional read-only preflight for the next Realtime patch.
-- Run the three statements separately. No DDL, grants or writes.
select to_regclass('realtime.messages') as messages_table,
       (select relrowsecurity from pg_catalog.pg_class where oid=to_regclass('realtime.messages')) as messages_rls,
       exists(select 1 from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace where n.nspname='realtime' and p.proname='send') as realtime_send_present;

select schemaname,tablename,policyname,permissive,roles,cmd,qual,with_check
from pg_catalog.pg_policies where schemaname='realtime' and tablename='messages' order by policyname;

select pubname,schemaname,tablename from pg_catalog.pg_publication_tables
where pubname='supabase_realtime' order by schemaname,tablename;
