-- MUTATION. Run only after successful precheck and without active matches/lobbies.
-- Replaces exactly one expression in the live function; no table or grant changes.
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
  if old_count=1 and hotfix_count=0 and dynamic_count=0 then chosen := old_anchor;
  elsif old_count=0 and hotfix_count=1 and dynamic_count=0 then chosen := hotfix_anchor;
  elsif old_count=0 and hotfix_count=0 and dynamic_count=1 and md5(replace(def,dynamic_anchor,old_anchor))=baseline then
    raise notice 'MP-05 riders: reeds geinstalleerd; gebruik verificatie';
    return;
  else raise exception 'MP-05 riders: onbekend of niet-uniek anker; niets gewijzigd'; end if;
  normalized := replace(def,chosen,old_anchor);
  if md5(normalized) is distinct from baseline then raise exception 'MP-05 riders: fingerprint wijkt af; niets gewijzigd'; end if;
  execute replace(def,chosen,dynamic_anchor);
  def := pg_get_functiondef(target);
  if (length(def)-length(replace(def,dynamic_anchor,'')))/length(dynamic_anchor)<>1 or
     md5(replace(def,dynamic_anchor,old_anchor)) is distinct from baseline or
     not (select prosecdef from pg_catalog.pg_proc where oid=target) or
     not has_function_privilege('authenticated',target,'execute') or has_function_privilege('anon',target,'execute') then
    raise exception 'MP-05 riders: controle mislukt; transactie teruggedraaid';
  end if;
END;
$mp05r$;
COMMIT;
