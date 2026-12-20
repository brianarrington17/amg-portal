-- AMG Portal: Phase 1 database setup
-- Run once in Supabase: SQL Editor > New query > paste all > Run.
-- Safe to re-run: it skips what already exists.

-- ---------- Roles ----------
do $$ begin
  create type public.app_role as enum
    ('company_admin','multi_unit_leader','general_manager','assistant_manager','maintenance');
exception when duplicate_object then null; end $$;

-- ---------- Stores ----------
create table if not exists public.stores (
  id          text primary key,             -- e.g. 'dq17490'
  name        text not null,                -- 'DQ #17490'
  brand       text not null check (brand in ('DQ','Bojangles','AEI')),
  location    text not null,
  has_drive_thru boolean not null default true,
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);

insert into public.stores (id,name,brand,location,has_drive_thru) values
  ('dq17490','DQ #17490','DQ','40 West',true),
  ('dq17599','DQ #17599','DQ','Plateau Plaza',true),
  ('dq18968','DQ #18968','DQ','Ferrum, VA',true),
  ('dq19324','DQ #19324','DQ','Danville, VA',true),
  ('boj516','Bojangles #516','Bojangles','Plateau Plaza',true),
  ('boj649','Bojangles #649','Bojangles','Marketplace Dr.',true),
  ('boj1031','Bojangles #1031','Bojangles','Moneta, VA',true),
  ('aei','AEI Food Stores','AEI','Plateau Plaza',false)
on conflict (id) do nothing;

-- ---------- People ----------
-- One row per login. Created automatically when a user is invited (trigger below).
create table if not exists public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  email      text not null,
  full_name  text,
  role       public.app_role not null default 'assistant_manager',
  active     boolean not null default true,       -- set false to remove access
  created_at timestamptz not null default now()
);

-- Which stores a leader, GM or assistant can reach. Company admins see all stores without rows here.
create table if not exists public.store_access (
  user_id    uuid not null references public.profiles(id) on delete cascade,
  store_id   text not null references public.stores(id) on delete cascade,
  granted_by uuid references public.profiles(id),
  granted_at timestamptz not null default now(),
  primary key (user_id, store_id)
);

-- ---------- Drive-thru daily stats ----------
create table if not exists public.drive_thru_daily (
  id            bigint generated always as identity primary key,
  store_id      text not null references public.stores(id),
  business_date date not null,
  cars          integer not null check (cars >= 0),
  total_sec     numeric(6,1) not null check (total_sec >= 0),  -- avg menu board to pull-away
  window_sec    numeric(6,1) check (window_sec >= 0),
  menu_sec      numeric(6,1) check (menu_sec >= 0),
  cars_over_goal integer check (cars_over_goal >= 0),
  dt_sales      numeric(12,2) check (dt_sales >= 0),
  notes         text check (char_length(notes) <= 1000),
  entered_by    uuid references public.profiles(id) default auth.uid(),
  updated_by    uuid references public.profiles(id) default auth.uid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (store_id, business_date)
);
create index if not exists drive_thru_daily_date_idx on public.drive_thru_daily (business_date);

-- Speed goals per brand (placeholders: change to your DQ / Bojangles targets)
create table if not exists public.speed_goals (
  brand      text primary key check (brand in ('DQ','Bojangles')),
  total_sec  integer not null default 240,
  window_sec integer not null default 60,
  menu_sec   integer not null default 45,
  updated_at timestamptz not null default now()
);
insert into public.speed_goals (brand) values ('DQ'),('Bojangles') on conflict do nothing;

-- ---------- Audit log ----------
create table if not exists public.audit_log (
  id         bigint generated always as identity primary key,
  at         timestamptz not null default now(),
  actor      uuid default auth.uid(),
  table_name text not null,
  action     text not null,
  row_before jsonb,
  row_after  jsonb
);

create or replace function public.audit_row() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.audit_log (table_name, action, row_before, row_after)
  values (tg_table_name, tg_op,
          case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
          case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end);
  return coalesce(new, old);
end $$;

drop trigger if exists audit_drive_thru on public.drive_thru_daily;
create trigger audit_drive_thru after insert or update or delete on public.drive_thru_daily
  for each row execute function public.audit_row();
drop trigger if exists audit_store_access on public.store_access;
create trigger audit_store_access after insert or update or delete on public.store_access
  for each row execute function public.audit_row();
drop trigger if exists audit_profiles on public.profiles;
create trigger audit_profiles after update or delete on public.profiles
  for each row execute function public.audit_row();

create or replace function public.touch_updated() returns trigger
language plpgsql set search_path = public as $$
begin new.updated_at := now(); new.updated_by := auth.uid(); return new; end $$;
drop trigger if exists touch_drive_thru on public.drive_thru_daily;
create trigger touch_drive_thru before update on public.drive_thru_daily
  for each row execute function public.touch_updated();

-- New login -> profile row (role defaults to assistant_manager until an admin changes it)
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, new.raw_user_meta_data->>'full_name')
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Access helpers ----------
create or replace function public.my_role() returns public.app_role
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid() and active
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() = 'company_admin', false)
$$;

create or replace function public.can_access_store(s text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or exists (
    select 1 from public.store_access a
    join public.profiles p on p.id = a.user_id
    where a.user_id = auth.uid() and a.store_id = s and p.active)
$$;

create or replace function public.role_of(u uuid) returns public.app_role
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = u
$$;

-- ---------- Row-level security ----------
alter table public.stores           enable row level security;
alter table public.profiles         enable row level security;
alter table public.store_access     enable row level security;
alter table public.drive_thru_daily enable row level security;
alter table public.speed_goals      enable row level security;
alter table public.audit_log        enable row level security;

-- stores: see the ones you can reach; admins edit
drop policy if exists stores_read on public.stores;
create policy stores_read on public.stores for select to authenticated using (public.can_access_store(id));
drop policy if exists stores_admin on public.stores;
create policy stores_admin on public.stores for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- profiles: yourself, admins see all, leaders see people at their stores
drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated using (
  id = auth.uid() or public.is_admin() or (
    public.my_role() = 'multi_unit_leader' and exists (
      select 1 from public.store_access a where a.user_id = profiles.id and public.can_access_store(a.store_id))));
drop policy if exists profiles_self_update on public.profiles;
create policy profiles_self_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());   -- name only; role/active guarded by trigger below
drop policy if exists profiles_admin on public.profiles;
create policy profiles_admin on public.profiles for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- store_access: admins manage all; leaders manage GM/assistant access at their own stores
drop policy if exists access_read on public.store_access;
create policy access_read on public.store_access for select to authenticated
  using (user_id = auth.uid() or public.is_admin() or (public.my_role() = 'multi_unit_leader' and public.can_access_store(store_id)));
drop policy if exists access_admin on public.store_access;
create policy access_admin on public.store_access for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists access_leader_add on public.store_access;
create policy access_leader_add on public.store_access for insert to authenticated with check (
  public.my_role() = 'multi_unit_leader' and public.can_access_store(store_id)
  and public.role_of(user_id) in ('general_manager','assistant_manager'));
drop policy if exists access_leader_remove on public.store_access;
create policy access_leader_remove on public.store_access for delete to authenticated using (
  public.my_role() = 'multi_unit_leader' and public.can_access_store(store_id)
  and public.role_of(user_id) in ('general_manager','assistant_manager'));

-- drive-thru: read/enter/edit at your stores; only admins delete
drop policy if exists dt_read on public.drive_thru_daily;
create policy dt_read on public.drive_thru_daily for select to authenticated using (public.can_access_store(store_id));
drop policy if exists dt_insert on public.drive_thru_daily;
create policy dt_insert on public.drive_thru_daily for insert to authenticated with check (
  public.can_access_store(store_id) and public.my_role() <> 'maintenance' and business_date <= current_date);
drop policy if exists dt_update on public.drive_thru_daily;
create policy dt_update on public.drive_thru_daily for update to authenticated
  using (public.can_access_store(store_id) and public.my_role() <> 'maintenance')
  with check (public.can_access_store(store_id) and business_date <= current_date);
drop policy if exists dt_delete on public.drive_thru_daily;
create policy dt_delete on public.drive_thru_daily for delete to authenticated using (public.is_admin());

-- goals: everyone signed in reads; admins change
drop policy if exists goals_read on public.speed_goals;
create policy goals_read on public.speed_goals for select to authenticated using (true);
drop policy if exists goals_admin on public.speed_goals;
create policy goals_admin on public.speed_goals for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- audit log: admins read only
drop policy if exists audit_read on public.audit_log;
create policy audit_read on public.audit_log for select to authenticated using (public.is_admin());

-- Block profile self-promotion: only admins change role/active (column-level guard)
create or replace function public.guard_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- auth.uid() is null when run from the SQL Editor (the owner), which is allowed
  if auth.uid() is not null and not public.is_admin() and (new.role <> old.role or new.active <> old.active) then
    raise exception 'Only a company admin can change role or access';
  end if;
  return new;
end $$;
drop trigger if exists guard_profile_trg on public.profiles;
create trigger guard_profile_trg before update on public.profiles
  for each row execute function public.guard_profile();
