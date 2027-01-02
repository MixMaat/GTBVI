-- MUTATION. Only for rollback of this exact migration, with no active matches/lobbies.
-- Set restore_az=true ONLY if precheck before installation reported hotfix-12.
BEGIN;
DO $mp05r$
DECLARE
  target oid := to_regprocedure('public.gtb_lobby_v1(integer,text,text,jsonb)');
  old_anchor constant text := $a$case when p_command->>'rider' in ('player','maya','axel','dante','kai','luna','sofia','victor','fugitive','psv-male','psv-female') then p_command->>'rider' else 'player' end$a$;
  hotfix_anchor constant text := $a$case when p_command->>'rider' in ('player','maya','axel','dante','kai','luna','sofia','victor','fugitive','psv-male','psv-female','az-female') then p_command->>'rider' else 'player' end$a$;
  dynamic_anchor constant text := $a$case when jsonb_typeof(p_command->'rider')='string' and length(p_command->>'rider') between 1 and 48 and (p_command->>'rider') collate pg_catalog."C" ~ '^[a-z][a-z0-9]*(-[a-z0-9]+)*$' and (p_command->>'rider') collate pg_catalog."C" !~ '[^a-z0-9-]' then p_command->>'rider' else 'player' end$a$;
  baseline constant text := '52fa77f29bd2fb5fcc97c7f356d2a868';
  def text;
  chosen text;
  normalized text;
  old_count integer;
  hotfix_count integer;
  dynamic_count integer;
  restore_az boolean := false;
BEGIN
  if target is null then raise exception 'MP-05 riders: lobbyfunctie ontbreekt'; end if;
  if not (select prosecdef from pg_catalog.pg_proc where oid=target) or
     not has_function_privilege('authenticated',target,'execute') or
     has_function_privilege('anon',target,'execute') then
    raise exception 'MP-05 riders: onverwachte beveiligingsinstellingen';
  end if;
  def := pg_get_functiondef(target);
  old_count := (length(def)-length(replace(def,old_anchor,'')))/length(old_anchor);
  hotfix_count := (length(def)-length(replace(def,hotfix_anchor,'')))/length(hotfix_anchor);
  dynamic_count := (length(def)-length(replace(def,dynamic_anchor,'')))/length(dynamic_anchor);
  if not (strpos(def, 'MP-05: ready build')>0 and strpos(def, 'MP-05: start build')>0 and strpos(def, $a$'{clientBuild}',case when$a$)>0) then
    raise exception 'MP-05 riders: buildbeveiliging ontbreekt';
  end if;
  if old_count<>0 or hotfix_count<>0 or dynamic_count<>1 or
     md5(replace(def,dynamic_anchor,old_anchor)) is distinct from baseline then
    raise exception 'MP-05 riders: onbekende functie; rollback gestopt';
  end if;
  chosen := case when restore_az then hotfix_anchor else old_anchor end;
  normalized := replace(def,dynamic_anchor,chosen);
  execute normalized;
  def := pg_get_functiondef(target);
  if def is distinct from normalized or
     not (select prosecdef from pg_catalog.pg_proc where oid=target) or
     not has_function_privilege('authenticated',target,'execute') or has_function_privilege('anon',target,'execute') then
    raise exception 'MP-05 riders: rollbackcontrole mislukt; transactie teruggedraaid';
  end if;
END;
$mp05r$;
COMMIT;
