-- MUTATION. Guarded in-place modification of the live function definition.
-- No tables, grants, existing match RPCs, triggers or realtime policies changed.
-- Run only when nobody is in an active match. If an anchor differs, stop.
BEGIN;
DO $mp05$
DECLARE
  target oid := to_regprocedure('public.gtb_lobby_v1(integer,text,text,jsonb)');
  def text;
  a text;
  b text;
BEGIN
  if target is null then raise exception 'MP-05: lobbyfunctie ontbreekt'; end if;
  if not (select prosecdef from pg_catalog.pg_proc where oid=target) or
    not has_function_privilege('authenticated',target,'execute') or has_function_privilege('anon',target,'execute') then
    raise exception 'MP-05: onverwachte beveiligingsinstellingen';
  end if;
  def := pg_get_functiondef(target);
  if strpos(def, $a$elsif t='ready' then$a$)=0 or strpos(def, $a$elsif t='start' then$a$)=0 then
    raise exception 'MP-05: onbekende lobbystructuur';
  end if;
  if strpos(def, 'MP-05: ready build')>0 or strpos(def, 'MP-05: start build')>0 then raise exception 'MP-05: reeds of gedeeltelijk geinstalleerd; gebruik verificatie'; end if;
  if not (strpos(def, $a$elsif t='ready' then$a$) < strpos(def, $a$if jsonb_typeof(p_command->'ready') is distinct from 'boolean'$a$) and strpos(def, $a$if jsonb_typeof(p_command->'ready') is distinct from 'boolean'$a$) < strpos(def, $a$elsif t='start' then$a$) and strpos(def, $a$elsif t='start' then$a$) < strpos(def, $a$if r->>'host'<>uid or jsonb_array_length(players)<>2$a$)) then raise exception 'MP-05: onverwachte volgorde lobbycommando'; end if;
  a := $old$if jsonb_typeof(p_command->'ready') is distinct from 'boolean'$old$;
  b := $new$if p_command->>'ready'='true' and (
      jsonb_typeof(p_command->'clientBuild') is distinct from 'string' or
      coalesce(p_command->>'clientBuild','') !~ '^[0-9a-f]{32}$' or
      p_command->'clientPeers' is distinct from (select jsonb_agg(x->>'id' order by (x->>'id') collate "C") from jsonb_array_elements(players) x)
    ) then err := 'GTBVI-versie of deelnemers gewijzigd. Open de actuele versie en meld je opnieuw gereed.'; -- MP-05: ready build
    elsif jsonb_typeof(p_command->'ready') is distinct from 'boolean'$new$;
  if (length(def)-length(replace(def,a,''))) <> length(a) then raise exception 'MP-05: anker 1 ontbreekt of is niet uniek; niets gewijzigd'; end if;
  def := replace(def,a,b);
  a := $old$jsonb_set(x,'{ready}',p_command->'ready')$old$;
  b := $new$jsonb_set(jsonb_set(x,'{ready}',p_command->'ready'),'{clientBuild}',case when p_command->>'ready'='true' then p_command->'clientBuild' else 'null'::jsonb end)$new$;
  if (length(def)-length(replace(def,a,''))) <> length(a) then raise exception 'MP-05: anker 2 ontbreekt of is niet uniek; niets gewijzigd'; end if;
  def := replace(def,a,b);
  a := $old$if r->>'host'<>uid or jsonb_array_length(players)<>2$old$;
  b := $new$if jsonb_typeof(p_command->'clientBuild') is distinct from 'string' or
      coalesce(p_command->>'clientBuild','') !~ '^[0-9a-f]{32}$' or
      p_command->'clientPeers' is distinct from (select jsonb_agg(x->>'id' order by (x->>'id') collate "C") from jsonb_array_elements(players) x) or
      exists(select 1 from jsonb_array_elements(players) x where x->>'clientBuild' is distinct from p_command->>'clientBuild')
    then err := 'Beide spelers moeten met dezelfde actuele GTBVI-build gereed zijn.'; -- MP-05: start build
    elsif r->>'host'<>uid or jsonb_array_length(players)<>2$new$;
  if (length(def)-length(replace(def,a,''))) <> length(a) then raise exception 'MP-05: anker 3 ontbreekt of is niet uniek; niets gewijzigd'; end if;
  def := replace(def,a,b);
  execute def;
END;
$mp05$;
COMMIT;
