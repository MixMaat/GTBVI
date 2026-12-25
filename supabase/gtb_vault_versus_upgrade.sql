create table if not exists public.gtbvi_vault_coop_v1 (
 code text not null, start_ms bigint not null, players jsonb not null default '{}', state jsonb, touched timestamptz not null default now(), primary key(code,start_ms)
);
alter table public.gtbvi_vault_coop_v1 enable row level security;
revoke all on public.gtbvi_vault_coop_v1 from anon, authenticated;
create or replace function public.gtb_vault_coop_v1(p_code text,p_start bigint,p_input jsonb,p_state jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid text:=auth.uid()::text; r jsonb; n bigint; result jsonb;
begin
 if uid is null or p_code !~ '^[A-Z0-9]{6}$' then raise exception 'Invalid session'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('gtbvi:'||p_code));
 select room into r from public.gtbvi_lobby_v1_rooms where code=p_code for update;
 if r is null or coalesce(r->'settings'->>'game','') not in ('vault-coop','vault-versus') or (r->>'startsAt')::bigint is distinct from p_start or jsonb_array_length(r->'players')<>2 or not exists(select 1 from jsonb_array_elements(r->'players') x where x->>'id'=uid) then raise exception 'Invalid room'; end if;
 if jsonb_typeof(p_input) is distinct from 'object' or length(p_input::text)>1000 or coalesce(length(p_state::text),0)>4000 then raise exception 'Invalid payload'; end if;
 n:=floor(extract(epoch from clock_timestamp())*1000);
 update public.gtbvi_lobby_v1_rooms set touched=now() where code=p_code;
 delete from public.gtbvi_vault_coop_v1 where touched<now()-interval '30 minutes';
 insert into public.gtbvi_vault_coop_v1(code,start_ms) values(p_code,p_start) on conflict do nothing;
 update public.gtbvi_vault_coop_v1 set players=jsonb_set(players,array[uid],p_input||jsonb_build_object('at',n)),state=case when r->>'host'=uid and p_state is not null then p_state else state end,touched=now() where code=p_code and start_ms=p_start returning jsonb_build_object('now',n,'players',players,'state',state) into result;
 return result;
end $$;
revoke all on function public.gtb_vault_coop_v1(text,bigint,jsonb,jsonb) from public,anon;
grant execute on function public.gtb_vault_coop_v1(text,bigint,jsonb,jsonb) to authenticated;
