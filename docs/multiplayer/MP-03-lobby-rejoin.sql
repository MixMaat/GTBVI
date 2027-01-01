-- Optional MP-03 server correction. Execute separately in Supabase SQL Editor
-- only when no multiplayer matches are active. Not a read-only query.
-- Guard: only patch the lobby function inspected in MP-02; no tables/ACL changes.
-- A duplicate join by an existing member becomes a read, not a readiness reset.
begin;
do $mp03$
declare
  fn oid := pg_catalog.to_regprocedure('public.gtb_lobby_v1(integer,text,text,jsonb)');
  original_hash constant text := 'e4523d9ad1015619285303ddd01c9fa5';
  needle constant text := $needle$players := r->'players'; select x into me from jsonb_array_elements(players) x where x->>'id'=uid;$needle$;
  insertion constant text := $insert$
 -- MP-03: a repeated join by the same authenticated member is idempotent.
 if t='join' and me is not null then t := 'read'; end if;$insert$;
  source_body text;
  source_def text;
  expected_body text;
  actual_body text;
  was_definer boolean;
  old_config text[];
  old_acl aclitem[];
  old_owner oid;
begin
  if fn is null then raise exception 'MP-03: lobby function missing; no changes made'; end if;
  select p.prosrc, pg_catalog.pg_get_functiondef(p.oid), p.prosecdef, p.proconfig, p.proacl, p.proowner
    into source_body, source_def, was_definer, old_config, old_acl, old_owner
    from pg_catalog.pg_proc p where p.oid=fn;
  if not was_definer then raise exception 'MP-03: unexpected security mode'; end if;
  if pg_catalog.strpos(source_body, needle || insertion) > 0
     and pg_catalog.md5(pg_catalog.replace(source_body, needle || insertion, needle)) = original_hash then
    raise notice 'MP-03: lobby correction already installed';
    return;
  end if;
  if pg_catalog.md5(source_body) <> original_hash then
    raise exception 'MP-03: installed lobby definition differs from MP-02; no changes made';
  end if;
  if pg_catalog.length(source_body) - pg_catalog.length(pg_catalog.replace(source_body, needle, '')) <> pg_catalog.length(needle)
     or pg_catalog.length(source_def) - pg_catalog.length(pg_catalog.replace(source_def, needle, '')) <> pg_catalog.length(needle) then
    raise exception 'MP-03: expected insertion point not unique; no changes made';
  end if;
  expected_body := pg_catalog.replace(source_body, needle, needle || insertion);
  execute pg_catalog.replace(source_def, needle, needle || insertion);
  select p.prosrc into actual_body from pg_catalog.pg_proc p where p.oid=fn;
  if actual_body is distinct from expected_body or not exists (
    select 1 from pg_catalog.pg_proc p where p.oid=fn and p.prosecdef=was_definer
      and p.proconfig is not distinct from old_config and p.proacl is not distinct from old_acl and p.proowner=old_owner
  ) then raise exception 'MP-03: verification failed; transaction rolled back'; end if;
  raise notice 'MP-03: lobby rejoin correction installed';
end;
$mp03$;
select pg_catalog.md5(p.prosrc) as body_fingerprint,
       pg_catalog.strpos(p.prosrc, 'MP-03: a repeated join') > 0 as rejoin_fix_present,
       p.prosecdef as security_definer
from pg_catalog.pg_proc p
where p.oid=pg_catalog.to_regprocedure('public.gtb_lobby_v1(integer,text,text,jsonb)');
commit;
