-- ONLY to roll back MP-04c, no active matches. MP-04b stays intact.
BEGIN;
DROP TRIGGER IF EXISTS gtbvi_mp04c_match_hint ON public.gtbvi_lobby_v1_rooms;
DROP POLICY IF EXISTS gtbvi_mp04c_receive_match_hint ON realtime.messages;
DROP FUNCTION IF EXISTS public.gtbvi_mp04c_notify_match();
DROP FUNCTION IF EXISTS public.gtbvi_mp04c_can_receive(text);
DROP SEQUENCE IF EXISTS public.gtbvi_mp04c_revision;
COMMIT;
