-- Additive migration. Existing lobby RPC and Wanted Ride remain unchanged.
create table if not exists public.gtbvi_sprint_samples_v1 (
 code text not null, start_ms bigint not null, uid text not null,
 sample jsonb not null, at_ms bigint not null, distances double precision[] not null,
 primary key(code,start_ms,uid)
);
alter table public.gtbvi_sprint_samples_v1 enable row level security;
revoke all on public.gtbvi_sprint_samples_v1 from public, anon, authenticated;
create or replace function public.gtb_sprint_match_v1(p_code text,p_start bigint,p_sample jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
 u text := auth.uid()::text; r jsonb; me jsonb; n bigint; old public.gtbvi_sprint_samples_v1%rowtype;
 d double precision[]; w double precision; cad double precision; speed double precision;
 i integer; a bigint; b bigint; overlap_ms bigint; result jsonb;
begin
 if u is null or p_code is null or p_code !~ '^[A-Z0-9]{6}$' or p_start is null or p_sample is null then raise exception 'Ongeldige aanvraag'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('gtbvi:'||p_code));
 n := floor(extract(epoch from clock_timestamp())*1000);
 select room into r from public.gtbvi_lobby_v1_rooms where code=p_code;
 if r is null or r->'settings'->>'game' is distinct from 'sprint8' or (r->>'startsAt')::bigint is distinct from p_start or jsonb_array_length(r->'players')<>2 or n<p_start or n>p_start+1180000 then raise exception 'Wedstrijd niet actief'; end if;
 select x into me from jsonb_array_elements(r->'players') x where x->>'id'=u;
 if me is null then raise exception 'Geen deelnemer'; end if;
 if jsonb_typeof(p_sample->'power') is distinct from 'number' or coalesce(jsonb_typeof(p_sample->'cadence'),'missing') not in ('number','null') or coalesce(jsonb_typeof(p_sample->'speed'),'missing') not in ('number','null') then raise exception 'Ongeldige meting'; end if;
 w := (p_sample->>'power')::double precision; cad := (p_sample->>'cadence')::double precision; speed := (p_sample->>'speed')::double precision;
 if w not between 0 and 3000 or cad not between 0 and 250 or speed not between 0 and 150 then raise exception 'Meting buiten bereik'; end if;
 select * into old from public.gtbvi_sprint_samples_v1 where code=p_code and start_ms=p_start and uid=u;
 if not found then d := array_fill(0::double precision,array[8]);
 else
 d := old.distances;
 if n-old.at_ms >= 250 then
 for i in 1..8 loop
 a := p_start+150000+(i-1)*120000; b := a+30000;
 overlap_ms := greatest(0,least(n,b)-greatest(old.at_ms,n-2000,a));
 d[i] := d[i]+6*(old.sample->>'power')::double precision/(me->>'ftp')::double precision*overlap_ms/1000;
 end loop;
 end if;
 end if;
 if old.at_ms is null or n-old.at_ms>=250 then
 insert into public.gtbvi_sprint_samples_v1 values(p_code,p_start,u,jsonb_build_object('power',w,'cadence',cad,'speed',speed),n,d)
 on conflict(code,start_ms,uid) do update set sample=excluded.sample,at_ms=excluded.at_ms,distances=excluded.distances;
 end if;
 update public.gtbvi_lobby_v1_rooms set touched=now() where code=p_code;
 delete from public.gtbvi_sprint_samples_v1 where at_ms<n-3600000;
 select coalesce(jsonb_agg(sample||jsonb_build_object('id',uid,'at',at_ms,'distances',distances)),'[]'::jsonb) into result from public.gtbvi_sprint_samples_v1 where code=p_code and start_ms=p_start;
 return jsonb_build_object('now',n,'players',result);
end $$;
revoke all on function public.gtb_sprint_match_v1(text,bigint,jsonb) from public, anon;
grant execute on function public.gtb_sprint_match_v1(text,bigint,jsonb) to authenticated;
