-- 011: Jolt temperature logs and inspections (Pride Guide, Pride Stride)
-- Run once in Supabase: SQL Editor > New query > paste all > Run. Safe to run more than once.
-- Data arrives through jolt_import(), called by the Mac sender with the same import token as the drive-thru data.

-- One row per list per day, done or not
create table if not exists public.jolt_lists (
  store_id      text not null references public.stores(id),
  business_date date not null,
  list          text not null,
  kind          text not null check (kind in ('temperature','inspection')),
  person        text,
  items         integer not null default 0,      -- items answered
  submitted     boolean not null,
  late          boolean not null default false,
  seconds       integer check (seconds >= 0),    -- first item to last item
  primary key (store_id, business_date, list)
);
create index if not exists jolt_lists_date_idx on public.jolt_lists (business_date);

-- Out-of-range readings only
create table if not exists public.jolt_readings (
  id            bigint generated always as identity primary key,
  store_id      text not null references public.stores(id),
  business_date date not null,
  list          text not null,
  item          text not null,
  person        text,
  reading       numeric(7,2) not null,
  allowed       text,
  off_by        numeric(7,2)                     -- degrees outside the range or away from the target
);
create index if not exists jolt_readings_store_idx on public.jolt_readings (store_id, business_date);

alter table public.jolt_lists enable row level security;
alter table public.jolt_readings enable row level security;
drop policy if exists jl_read on public.jolt_lists;
create policy jl_read on public.jolt_lists for select to authenticated using (public.can_access_store(store_id) and public.my_role() <> 'maintenance');
drop policy if exists jr_read on public.jolt_readings;
create policy jr_read on public.jolt_readings for select to authenticated using (public.can_access_store(store_id) and public.my_role() <> 'maintenance');

-- Replaces everything on file for the day
create or replace function public.jolt_import(p_token text, p_payload jsonb)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  h text; d date; n_lists int; n_readings int;
begin
  h := encode(sha256(convert_to(coalesce(p_token,''),'UTF8')),'hex');
  update public.hme_import_tokens set last_used = now() where token_hash = h and active;
  if not found then raise exception 'invalid import token' using errcode = '28000'; end if;

  d := (p_payload->>'business_date')::date;
  if d is null or d > current_date then raise exception 'bad date'; end if;
  if coalesce(jsonb_array_length(p_payload->'lists'), 0) = 0 then raise exception 'no lists'; end if;

  delete from public.jolt_lists where business_date = d;
  delete from public.jolt_readings where business_date = d;
  insert into public.jolt_lists (store_id, business_date, list, kind, person, items, submitted, late, seconds)
  select r.store_id, d, r.list, r.kind, r.person, r.items, r.submitted, r.late, r.seconds
  from jsonb_to_recordset(p_payload->'lists') as r(store_id text, list text, kind text, person text, items int, submitted boolean, late boolean, seconds int);
  get diagnostics n_lists = row_count;
  insert into public.jolt_readings (store_id, business_date, list, item, person, reading, allowed, off_by)
  select r.store_id, d, r.list, r.item, r.person, r.reading, r.allowed, r.off_by
  from jsonb_to_recordset(p_payload->'readings') as r(store_id text, list text, item text, person text, reading numeric, allowed text, off_by numeric);
  get diagnostics n_readings = row_count;
  return jsonb_build_object('date', d, 'lists', n_lists, 'readings', n_readings);
end $$;
revoke all on function public.jolt_import(text, jsonb) from public;
grant execute on function public.jolt_import(text, jsonb) to anon, authenticated;
