-- MP-04b: database mutation. Run as one statement batch, only with no active matches.
-- No replacement of any existing RPC, no access grant on GTBVI tables, no publication changes.
BEGIN;
DO $check$
BEGIN
  IF pg_catalog.to_regclass('public.gtbvi_lobby_v1_rooms') IS NULL
     OR pg_catalog.to_regclass('realtime.messages') IS NULL
     OR pg_catalog.to_regprocedure('realtime.send(jsonb,text,text,boolean)') IS NULL
     OR pg_catalog.to_regprocedure('realtime.topic()') IS NULL THEN
    RAISE EXCEPTION 'MP-04b: required Realtime or lobby infrastructure missing';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_class WHERE oid = 'realtime.messages'::regclass AND relrowsecurity) THEN
    RAISE EXCEPTION 'MP-04b: Realtime RLS is not enabled';
  END IF;
  -- Earlier preflight showed zero policies; do not silently combine with unknown grants.
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_policies WHERE schemaname = 'realtime' AND tablename = 'messages'
             AND policyname <> 'gtbvi_mp04b_receive_lobby_hint') THEN
    RAISE EXCEPTION 'MP-04b: other Realtime policies exist; review before applying';
  END IF;
END $check$;

-- A private topic is specific to one authenticated member of one current room.
-- Never expose the room record itself through this function.
CREATE OR REPLACE FUNCTION public.gtbvi_mp04b_can_receive(topic_name text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $fn$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.gtbvi_lobby_v1_rooms AS r
    WHERE r.code = pg_catalog.split_part(topic_name, ':', 4)
      AND topic_name = 'gtbvi:lobby:v1:' || r.code || ':' || auth.uid()::text
      AND r.touched >= pg_catalog.now() - interval '30 minutes'
      AND EXISTS (SELECT 1 FROM pg_catalog.jsonb_array_elements(
        CASE WHEN pg_catalog.jsonb_typeof(r.room->'players') = 'array' THEN r.room->'players' ELSE '[]'::jsonb END
      ) AS p(player) WHERE p.player->>'id' = auth.uid()::text)
  );
$fn$;
REVOKE ALL ON FUNCTION public.gtbvi_mp04b_can_receive(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gtbvi_mp04b_can_receive(text) TO authenticated;

DROP POLICY IF EXISTS gtbvi_mp04b_receive_lobby_hint ON realtime.messages;
CREATE POLICY gtbvi_mp04b_receive_lobby_hint ON realtime.messages
  FOR SELECT TO authenticated
  USING (extension = 'broadcast' AND public.gtbvi_mp04b_can_receive(realtime.topic()));
-- Intentionally no INSERT policy: players may not broadcast to these channels.

CREATE OR REPLACE FUNCTION public.gtbvi_mp04b_notify_lobby()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $fn$
DECLARE member_id text;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF OLD.room IS NOT DISTINCT FROM NEW.room THEN RETURN NEW; END IF;
  END IF;
  -- No gameplay samples or snapshots. An unchanged RPC read/touched update does not emit.
  -- Removed players receive no new hints even if their connection has cached permissions.
  FOR member_id IN
    SELECT DISTINCT p.player->>'id'
    FROM pg_catalog.jsonb_array_elements(
      CASE WHEN pg_catalog.jsonb_typeof(NEW.room->'players') = 'array' THEN NEW.room->'players' ELSE '[]'::jsonb END
    ) AS p(player)
    WHERE (p.player->>'id') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  LOOP
    BEGIN
      PERFORM realtime.send('{"v":1}'::jsonb, 'room_changed',
        'gtbvi:lobby:v1:' || NEW.code || ':' || member_id, true);
    EXCEPTION WHEN OTHERS THEN
      -- A broadcast failure must not break the existing authoritative RPC.
      RAISE WARNING 'GTBVI realtime hint unavailable (%).', SQLSTATE;
    END;
  END LOOP;
  RETURN NEW;
END;
$fn$;
REVOKE ALL ON FUNCTION public.gtbvi_mp04b_notify_lobby() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS gtbvi_mp04b_lobby_hint ON public.gtbvi_lobby_v1_rooms;
CREATE TRIGGER gtbvi_mp04b_lobby_hint
  AFTER INSERT OR UPDATE OF room ON public.gtbvi_lobby_v1_rooms
  FOR EACH ROW EXECUTE FUNCTION public.gtbvi_mp04b_notify_lobby();
COMMIT;

-- Verification (does not prove delivery or actual authorization end to end).
SELECT
  EXISTS (SELECT 1 FROM pg_catalog.pg_policies WHERE schemaname='realtime' AND tablename='messages' AND policyname='gtbvi_mp04b_receive_lobby_hint' AND cmd='SELECT') AS receive_policy_present,
  EXISTS (SELECT 1 FROM pg_catalog.pg_trigger WHERE tgrelid='public.gtbvi_lobby_v1_rooms'::regclass AND tgname='gtbvi_mp04b_lobby_hint' AND tgenabled='O') AS lobby_trigger_enabled,
  pg_catalog.has_function_privilege('authenticated','public.gtbvi_mp04b_can_receive(text)','EXECUTE') AS authenticated_receive_check,
  pg_catalog.has_function_privilege('anon','public.gtbvi_mp04b_can_receive(text)','EXECUTE') AS anon_receive_check,
  pg_catalog.has_function_privilege('authenticated','public.gtbvi_mp04b_notify_lobby()','EXECUTE') AS authenticated_can_call_trigger;
