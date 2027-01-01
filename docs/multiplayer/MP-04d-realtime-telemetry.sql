-- MP-04d pilot (MUTATION). Run only after CI and with no active matches.
-- Sprint 8 only. Existing RPCs, scores, grants and safety are untouched.
-- Database Broadcast persists samples in realtime.messages (Supabase retention).
BEGIN;
DO $check$
BEGIN
  IF pg_catalog.to_regclass('public.gtbvi_sprint_samples_v1') IS NULL OR
     pg_catalog.to_regclass('public.gtbvi_lobby_v1_rooms') IS NULL OR
     pg_catalog.to_regprocedure('realtime.send(jsonb,text,text,boolean)') IS NULL OR
     pg_catalog.to_regprocedure('public.gtbvi_mp04c_can_receive(text)') IS NULL THEN
    RAISE EXCEPTION 'MP-04d: prerequisites missing';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_policies WHERE schemaname='realtime' AND tablename='messages' AND policyname='gtbvi_mp04c_receive_match_hint' AND cmd='SELECT') OR
     NOT EXISTS (SELECT 1 FROM pg_catalog.pg_class WHERE oid='realtime.messages'::regclass AND relrowsecurity) OR
     EXISTS (SELECT 1 FROM pg_catalog.pg_policies WHERE schemaname='realtime' AND tablename='messages' AND policyname NOT IN ('gtbvi_mp04b_receive_lobby_hint','gtbvi_mp04c_receive_match_hint')) THEN
    RAISE EXCEPTION 'MP-04d: unexpected Realtime authorization';
  END IF;
  IF (SELECT count(*) FROM pg_catalog.pg_attribute WHERE attrelid='public.gtbvi_sprint_samples_v1'::regclass AND attnum>0 AND NOT attisdropped AND attname IN ('code','start_ms','uid','sample','at_ms')) <> 5 THEN
    RAISE EXCEPTION 'MP-04d: unexpected sample schema';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_trigger WHERE tgrelid='public.gtbvi_lobby_v1_rooms'::regclass AND tgname='gtbvi_mp04c_match_hint' AND tgenabled='O') OR
     NOT EXISTS (SELECT 1 FROM pg_catalog.pg_trigger WHERE tgrelid='public.gtbvi_lobby_v1_rooms'::regclass AND tgname='gtbvi_mp04b_lobby_hint' AND tgenabled='O') THEN
    RAISE EXCEPTION 'MP-04d: existing lobby/match triggers missing';
  END IF;
END $check$;

CREATE OR REPLACE FUNCTION public.gtbvi_mp04d_notify_sprint_sample()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $fn$
DECLARE r jsonb; member_id text; sender_id text; k text; val jsonb; max_val numeric; payload jsonb;
BEGIN
  -- A failed diagnostic broadcast must not break the existing match RPC.
  BEGIN
    sender_id := NEW.uid::text;
    IF auth.uid() IS NULL OR sender_id IS DISTINCT FROM auth.uid()::text OR
       NEW.code !~ '^[A-Z0-9]{6}$' OR NEW.start_ms IS NULL OR NEW.start_ms <= 0 OR
       NEW.at_ms IS NULL OR NEW.at_ms < NEW.start_ms OR NEW.at_ms > NEW.start_ms + 1180000 THEN RETURN NEW; END IF;
    -- At most one sample per sender per server-second bucket; no extra table.
    IF TG_OP='UPDATE' THEN
      IF NEW.at_ms <= OLD.at_ms OR NEW.at_ms / 1000 = OLD.at_ms / 1000 THEN RETURN NEW; END IF;
    END IF;
    SELECT room INTO r FROM public.gtbvi_lobby_v1_rooms WHERE code=NEW.code;
    IF r IS NULL OR r->'settings'->>'game' IS DISTINCT FROM 'sprint8' OR
       r->>'startsAt' IS DISTINCT FROM NEW.start_ms::text OR
       pg_catalog.jsonb_typeof(r->'players') IS DISTINCT FROM 'array' OR
       NOT EXISTS (SELECT 1 FROM pg_catalog.jsonb_array_elements(r->'players') AS p(player) WHERE p.player->>'id'=sender_id) THEN RETURN NEW; END IF;
    -- Project only the three explicitly permitted metrics, not raw input/state,
    -- distances, names, FTP, HR or trainer settings. Reject malformed values.
    IF pg_catalog.jsonb_typeof(NEW.sample) IS DISTINCT FROM 'object' THEN RETURN NEW; END IF;
    FOREACH k IN ARRAY ARRAY['power','cadence','speed'] LOOP
      val := NEW.sample->k;
      max_val := CASE k WHEN 'power' THEN 3000 WHEN 'cadence' THEN 250 ELSE 150 END;
      IF val IS NULL THEN RETURN NEW; END IF;
      IF pg_catalog.jsonb_typeof(val)='null' THEN CONTINUE; END IF;
      IF pg_catalog.jsonb_typeof(val) IS DISTINCT FROM 'number' THEN RETURN NEW; END IF;
      IF (val::text)::numeric NOT BETWEEN 0 AND max_val THEN RETURN NEW; END IF;
    END LOOP;
    payload := pg_catalog.jsonb_build_object('v',1,'start',NEW.start_ms,'sender',sender_id,'at',NEW.at_ms,
      'power',NEW.sample->'power','cadence',NEW.sample->'cadence','speed',NEW.sample->'speed');
    -- Recheck current membership for every recipient. Never broadcast to old
    -- members even if the websocket still has cached authorization.
    FOR member_id IN SELECT DISTINCT p.player->>'id' FROM pg_catalog.jsonb_array_elements(r->'players') AS p(player)
      WHERE p.player->>'id' <> sender_id AND (p.player->>'id') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    LOOP
      BEGIN
        PERFORM realtime.send(payload,'match_telemetry','gtbvi:match:v1:' || NEW.code || ':' || NEW.start_ms::text || ':' || member_id,true);
      EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'GTBVI telemetry broadcast unavailable (%).', SQLSTATE;
      END;
    END LOOP;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'GTBVI telemetry projection unavailable (%).', SQLSTATE;
  END;
  RETURN NEW;
END;
$fn$;
REVOKE ALL ON FUNCTION public.gtbvi_mp04d_notify_sprint_sample() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS gtbvi_mp04d_sprint_telemetry ON public.gtbvi_sprint_samples_v1;
CREATE TRIGGER gtbvi_mp04d_sprint_telemetry AFTER INSERT OR UPDATE OF at_ms ON public.gtbvi_sprint_samples_v1
FOR EACH ROW EXECUTE FUNCTION public.gtbvi_mp04d_notify_sprint_sample();
COMMIT;
SELECT
  EXISTS (SELECT 1 FROM pg_catalog.pg_trigger WHERE tgrelid='public.gtbvi_sprint_samples_v1'::regclass AND tgname='gtbvi_mp04d_sprint_telemetry' AND tgenabled='O') AS telemetry_trigger_enabled,
  EXISTS (SELECT 1 FROM pg_catalog.pg_trigger WHERE tgrelid='public.gtbvi_lobby_v1_rooms'::regclass AND tgname='gtbvi_mp04c_match_hint' AND tgenabled='O') AS match_trigger_retained,
  EXISTS (SELECT 1 FROM pg_catalog.pg_policies WHERE schemaname='realtime' AND tablename='messages' AND policyname='gtbvi_mp04c_receive_match_hint') AS match_policy_retained,
  pg_catalog.has_function_privilege('authenticated','public.gtbvi_mp04d_notify_sprint_sample()','EXECUTE') AS authenticated_can_call_trigger,
  pg_catalog.has_function_privilege('anon','public.gtbvi_mp04d_notify_sprint_sample()','EXECUTE') AS anon_can_call_trigger;
