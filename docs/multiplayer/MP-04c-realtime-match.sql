-- MP-04c: mutation, run the entire batch after CI, with no active matches.
-- Add private match-scoped hints only; no replacement of RPCs, no gameplay writes,
-- no change to the MP-04b policy/trigger, no direct access to GTBVI tables.
BEGIN;
DO $check$
BEGIN
  IF pg_catalog.to_regclass('public.gtbvi_lobby_v1_rooms') IS NULL
     OR pg_catalog.to_regclass('realtime.messages') IS NULL
     OR pg_catalog.to_regprocedure('realtime.send(jsonb,text,text,boolean)') IS NULL
     OR pg_catalog.to_regprocedure('realtime.topic()') IS NULL THEN
    RAISE EXCEPTION 'MP-04c: missing Realtime infrastructure';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_class WHERE oid='realtime.messages'::regclass AND relrowsecurity)
    OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_policies WHERE schemaname='realtime' AND tablename='messages' AND policyname='gtbvi_mp04b_receive_lobby_hint' AND cmd='SELECT')
    OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_trigger WHERE tgrelid='public.gtbvi_lobby_v1_rooms'::regclass AND tgname='gtbvi_mp04b_lobby_hint' AND tgenabled='O') THEN
    RAISE EXCEPTION 'MP-04c: install and verify MP-04b first';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_policies WHERE schemaname='realtime' AND tablename='messages'
             AND policyname NOT IN ('gtbvi_mp04b_receive_lobby_hint','gtbvi_mp04c_receive_match_hint')) THEN
    RAISE EXCEPTION 'MP-04c: unexpected Realtime policy; review before applying';
  END IF;
END $check$;

CREATE SEQUENCE IF NOT EXISTS public.gtbvi_mp04c_revision AS bigint NO CYCLE;
REVOKE ALL ON SEQUENCE public.gtbvi_mp04c_revision FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.gtbvi_mp04c_can_receive(topic_name text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $fn$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.gtbvi_lobby_v1_rooms AS r
    WHERE r.code = pg_catalog.split_part(topic_name, ':', 4)
      AND r.room->>'startsAt' ~ '^[1-9][0-9]{0,15}$'
      AND topic_name = 'gtbvi:match:v1:' || r.code || ':' || (r.room->>'startsAt') || ':' || auth.uid()::text
      AND r.touched >= pg_catalog.now() - interval '30 minutes'
      AND EXISTS (SELECT 1 FROM pg_catalog.jsonb_array_elements(
        CASE WHEN pg_catalog.jsonb_typeof(r.room->'players')='array' THEN r.room->'players' ELSE '[]'::jsonb END
      ) AS p(player) WHERE p.player->>'id'=auth.uid()::text)
  );
$fn$;
REVOKE ALL ON FUNCTION public.gtbvi_mp04c_can_receive(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gtbvi_mp04c_can_receive(text) TO authenticated;
DROP POLICY IF EXISTS gtbvi_mp04c_receive_match_hint ON realtime.messages;
CREATE POLICY gtbvi_mp04c_receive_match_hint ON realtime.messages
  FOR SELECT TO authenticated
  USING (extension='broadcast' AND public.gtbvi_mp04c_can_receive(realtime.topic()));
-- No client INSERT policy, no client access to the sequence or trigger.

CREATE OR REPLACE FUNCTION public.gtbvi_mp04c_notify_match()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $fn$
DECLARE start_text text; revision_text text; member_id text;
BEGIN
  -- A lobby read or gameplay heartbeat may update touched without changing room.
  -- Only old active/countdown matches receive an invalidation, never new matches
  -- via an old subscription. Removed members get at most an old-match hint.
  IF TG_OP='UPDATE' THEN
    IF OLD.room IS NOT DISTINCT FROM NEW.room THEN RETURN NEW; END IF;
  END IF;
  start_text := OLD.room->>'startsAt';
  IF start_text IS NOT NULL AND start_text ~ '^[1-9][0-9]{0,15}$' THEN
    BEGIN
      revision_text := pg_catalog.nextval('public.gtbvi_mp04c_revision'::regclass)::text;
      FOR member_id IN
        SELECT DISTINCT p.player->>'id' FROM pg_catalog.jsonb_array_elements(
          CASE WHEN pg_catalog.jsonb_typeof(OLD.room->'players')='array' THEN OLD.room->'players' ELSE '[]'::jsonb END
        ) AS p(player)
        WHERE (p.player->>'id') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      LOOP
        BEGIN
          PERFORM realtime.send(pg_catalog.jsonb_build_object('v',1,'start',start_text::bigint,'revision',revision_text),
            'match_changed','gtbvi:match:v1:' || OLD.code || ':' || start_text || ':' || member_id,true);
        EXCEPTION WHEN OTHERS THEN
          RAISE WARNING 'GTBVI match hint unavailable (%).', SQLSTATE;
        END;
      END LOOP;
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'GTBVI match hints unavailable (%).', SQLSTATE;
    END;
  END IF;
  IF TG_OP='DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$fn$;
REVOKE ALL ON FUNCTION public.gtbvi_mp04c_notify_match() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS gtbvi_mp04c_match_hint ON public.gtbvi_lobby_v1_rooms;
CREATE TRIGGER gtbvi_mp04c_match_hint AFTER UPDATE OF room OR DELETE ON public.gtbvi_lobby_v1_rooms
  FOR EACH ROW EXECUTE FUNCTION public.gtbvi_mp04c_notify_match();
COMMIT;

-- Installation checks only, not a proof of end-to-end authorization or delivery.
SELECT
  EXISTS (SELECT 1 FROM pg_catalog.pg_policies WHERE schemaname='realtime' AND tablename='messages' AND policyname='gtbvi_mp04c_receive_match_hint' AND cmd='SELECT') AS match_policy_present,
  EXISTS (SELECT 1 FROM pg_catalog.pg_trigger WHERE tgrelid='public.gtbvi_lobby_v1_rooms'::regclass AND tgname='gtbvi_mp04c_match_hint' AND tgenabled='O') AS match_trigger_enabled,
  EXISTS (SELECT 1 FROM pg_catalog.pg_trigger WHERE tgrelid='public.gtbvi_lobby_v1_rooms'::regclass AND tgname='gtbvi_mp04b_lobby_hint' AND tgenabled='O') AS lobby_trigger_retained,
  pg_catalog.has_function_privilege('authenticated','public.gtbvi_mp04c_can_receive(text)','EXECUTE') AS authenticated_receive_check,
  pg_catalog.has_function_privilege('anon','public.gtbvi_mp04c_can_receive(text)','EXECUTE') AS anon_receive_check,
  pg_catalog.has_function_privilege('authenticated','public.gtbvi_mp04c_notify_match()','EXECUTE') AS authenticated_can_call_trigger,
  pg_catalog.has_sequence_privilege('authenticated','public.gtbvi_mp04c_revision','USAGE') AS authenticated_sequence_usage;
