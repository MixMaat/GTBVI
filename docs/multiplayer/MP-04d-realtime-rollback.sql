-- Mutation: removes ONLY MP-04d pilot. Existing RPC, policies and status hints remain.
BEGIN;
DROP TRIGGER IF EXISTS gtbvi_mp04d_sprint_telemetry ON public.gtbvi_sprint_samples_v1;
DROP FUNCTION IF EXISTS public.gtbvi_mp04d_notify_sprint_sample();
COMMIT;
