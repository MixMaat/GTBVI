-- Optional rollback of MP-04b database changes only. Do not run during active matches.
BEGIN;
DROP TRIGGER IF EXISTS gtbvi_mp04b_lobby_hint ON public.gtbvi_lobby_v1_rooms;
DROP POLICY IF EXISTS gtbvi_mp04b_receive_lobby_hint ON realtime.messages;
DROP FUNCTION IF EXISTS public.gtbvi_mp04b_notify_lobby();
DROP FUNCTION IF EXISTS public.gtbvi_mp04b_can_receive(text);
COMMIT;
-- Existing RPC and polling remain unchanged. Clients fall back to polling.
