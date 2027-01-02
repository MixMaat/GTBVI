-- Separate GTBVI state; no changes to Wanted Ride tables.
create table if not exists public.gtbvi_lobby_v1_rooms (
 code text primary key, room jsonb not null, touched timestamptz not null default now()
);
alter table public.gtbvi_lobby_v1_rooms enable row level security;
revoke all on public.gtbvi_lobby_v1_rooms from anon, authenticated;
create or replace function public.gtb_lobby_v1(p_version integer,p_code text,p_game text,p_command jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
 uid text := auth.uid()::text; r jsonb; players jsonb; me jsonb; s jsonb;
 t text := p_command->>'type'; n bigint := floor(extract(epoch from clock_timestamp())*1000); err text; ftp numeric;
begin
 if uid is null or p_version is distinct from 1 or p_code is null or p_code !~ '^[A-Z0-9]{6}$' or p_game is null or p_game not in ('sprint8','vluchten','vault-coop','vault-versus') then raise exception 'Ongeldige aanvraag'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('gtbvi:'||p_code));
 delete from public.gtbvi_lobby_v1_rooms where code=p_code and touched < now()-interval '30 minutes';
 select room into r from public.gtbvi_lobby_v1_rooms where code=p_code for update;
 if t='create' and ((p_game='vault-coop' and coalesce(p_command->>'hostRole','') not in ('power','cadence')) or (p_game='vault-versus' and coalesce(p_command->>'hostRole','') not in ('cracker','guard'))) then raise exception 'Ongeldige rol'; end if;
 if t='create' then
   if r is not null then err := 'Kamercode bestaat al.'; else r := jsonb_build_object('code',p_code,'host',uid,'players','[]'::jsonb,'settings',jsonb_build_object('game',p_game,'duration',5,'simulator',true) || case when p_game in ('vault-coop','vault-versus') then jsonb_build_object('hostRole',p_command->>'hostRole') else '{}'::jsonb end,'startsAt',null); end if;
 elsif r is null then err := 'Kamer niet gevonden.'; end if;
 if err is null and r->'settings'->>'game' <> p_game then err := 'Kamer hoort bij een ander spel.'; end if;
 if err is not null then return jsonb_build_object('room',null,'now',n,'error',err); end if;
 players := r->'players'; select x into me from jsonb_array_elements(players) x where x->>'id'=uid;
 if t in ('create','join') then
   if me is null then
     if jsonb_array_length(players)>=2 or r->>'startsAt' is not null then err := 'Kamer is vol of gestart.';
     elsif jsonb_typeof(p_command->'name') is distinct from 'string' or length(trim(p_command->>'name')) not between 1 and 40 or jsonb_typeof(p_command->'ftp') is distinct from 'number' then err := 'Ongeldig profiel.';
     else ftp := (p_command->>'ftp')::numeric; if ftp not between 1 and 2000 then err := 'Ongeldig FTP.'; else players := players || jsonb_build_array(jsonb_build_object('id',uid,'name',trim(p_command->>'name'),'ftp',ftp,'rider',case when jsonb_typeof(p_command->'rider')='string' and length(p_command->>'rider') between 1 and 48 and (p_command->>'rider') collate pg_catalog."C" ~ '^[a-z][a-z0-9]*(-[a-z0-9]+)*$' and (p_command->>'rider') collate pg_catalog."C" !~ '[^a-z0-9-]' then p_command->>'rider' else 'player' end,'trainer','none','ready',false)); end if; end if;
   end if;
 elsif me is null then err := 'Je bent geen deelnemer.';
 elsif t='read' then null;
 elsif t='leave' then
   select coalesce(jsonb_agg(x),'[]'::jsonb) into players from jsonb_array_elements(players) x where x->>'id'<>uid;
   if r->>'host'=uid and p_game in ('vault-coop','vault-versus') then r := jsonb_set(r,'{settings,hostRole}',to_jsonb(case r->'settings'->>'hostRole' when 'power' then 'cadence' when 'cadence' then 'power' when 'cracker' then 'guard' else 'cracker' end)); end if;
   if r->>'host'=uid then r := jsonb_set(r,'{host}',to_jsonb(coalesce(players->0->>'id',''))); end if;
 elsif t='trainer' then
   if coalesce(p_command->>'trainer','') not in ('none','real','simulator') then err := 'Ongeldige trainer.';
   elsif me->>'trainer'=p_command->>'trainer' then t := 'read';
   else select jsonb_agg(case when x->>'id'=uid then jsonb_set(x,'{trainer}',p_command->'trainer') else x end) into players from jsonb_array_elements(players) x; end if;
 elsif coalesce((r->>'startsAt')::bigint,0)>n then err := 'Countdown loopt.';
 elsif t='settings' then
   s := p_command->'settings';
   if r->>'host'<>uid or (p_game in ('vault-coop','vault-versus') and s->>'hostRole' is distinct from r->'settings'->>'hostRole') or s->>'game' is distinct from p_game or coalesce(s->>'duration','') not in ('5','10','15','20') or jsonb_typeof(s->'duration') is distinct from 'number' or jsonb_typeof(s->'simulator') is distinct from 'boolean' then err := 'Ongeldige instellingen.'; else r := jsonb_set(r,'{settings}',s); end if;
 elsif t='ready' then
   if jsonb_typeof(p_command->'ready') is distinct from 'boolean' or (p_command->>'ready'='true' and (me->>'trainer'='none' or (me->>'trainer'='simulator' and r->'settings'->>'simulator'='false'))) then err := 'Verbind een toegestane trainer.';
   else select jsonb_agg(case when x->>'id'=uid then jsonb_set(x,'{ready}',p_command->'ready') else x end) into players from jsonb_array_elements(players) x; r := jsonb_set(r,'{startsAt}','null'); end if;
 elsif t='start' then
   if r->>'host'<>uid or jsonb_array_length(players)<>2 or exists(select 1 from jsonb_array_elements(players) x where x->>'ready' is distinct from 'true') then err := 'Beide spelers moeten gereed zijn.'; else r := jsonb_set(r,'{startsAt}',to_jsonb(n+8000)); end if;
 else err := 'Onbekend commando.'; end if;
 if err is not null then return jsonb_build_object('room',null,'now',n,'error',err); end if;
 if t in ('create','join','leave','trainer','settings') then
   select coalesce(jsonb_agg(jsonb_set(x,'{ready}','false')),'[]'::jsonb) into players from jsonb_array_elements(players) x;
   r := jsonb_set(r,'{startsAt}','null');
 end if;
 r := jsonb_set(r,'{players}',players);
 if jsonb_array_length(players)=0 then delete from public.gtbvi_lobby_v1_rooms where code=p_code; r := null;
 else insert into public.gtbvi_lobby_v1_rooms(code,room,touched) values(p_code,r,now()) on conflict(code) do update set room=excluded.room,touched=excluded.touched; end if;
 return jsonb_build_object('room',r,'now',n);
end $$;
revoke all on function public.gtb_lobby_v1(integer,text,text,jsonb) from public, anon;
grant execute on function public.gtb_lobby_v1(integer,text,text,jsonb) to authenticated;
