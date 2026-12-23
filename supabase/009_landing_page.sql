-- 009: Location landing pages: daily checklist ticks and "What happened?" answers
-- Run once in Supabase: SQL Editor > New query > paste all > Run. Safe to run more than once.
-- Company admins can read everything here but not write: their view of a manager's page is view only.

create or replace function public.can_run_store(s text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() in ('general_manager','assistant_manager','multi_unit_leader'), false) and public.can_access_store(s)
$$;

-- ---------- Checklist: one row per item that is done; unticking removes the row ----------
create table if not exists public.daily_checks (
  store_id   text not null references public.stores(id),
  check_date date not null,                 -- the day, or that week's Monday for Monday items
  item       text not null check (item ~ '^[a-z_]{2,30}$'),
  done_by    uuid not null references public.profiles(id) default auth.uid(),
  done_at    timestamptz not null default now(),
  primary key (store_id, check_date, item)
);
create index if not exists daily_checks_date_idx on public.daily_checks (check_date);

drop trigger if exists audit_daily_checks on public.daily_checks;
create trigger audit_daily_checks after insert or update or delete on public.daily_checks
  for each row execute function public.audit_row();

alter table public.daily_checks enable row level security;
drop policy if exists dc_read on public.daily_checks;
create policy dc_read on public.daily_checks for select to authenticated using (public.can_access_store(store_id));
drop policy if exists dc_insert on public.daily_checks;
create policy dc_insert on public.daily_checks for insert to authenticated
  with check (public.can_run_store(store_id) and done_by = auth.uid());
drop policy if exists dc_delete on public.daily_checks;
create policy dc_delete on public.daily_checks for delete to authenticated using (public.can_run_store(store_id));

-- ---------- Answers to flags ----------
create table if not exists public.flag_answers (
  store_id    text not null references public.stores(id),
  flag_key    text not null check (flag_key ~ '^[a-z_]{2,30}$'),   -- e.g. 'waits', 'sales', 'clock'
  flag_date   date not null,                -- the day it is about, or that week's Monday for week-long flags
  category    text not null,
  title       text not null,                -- the flag as the manager saw it
  figures     text not null,
  reasons     text[] not null default '{}',
  note        text check (char_length(note) <= 1000),
  answered_by uuid references public.profiles(id) default auth.uid(),
  updated_by  uuid references public.profiles(id) default auth.uid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (store_id, flag_key, flag_date)
);
create index if not exists flag_answers_date_idx on public.flag_answers (flag_date);

drop trigger if exists audit_flag_answers on public.flag_answers;
create trigger audit_flag_answers after insert or update or delete on public.flag_answers
  for each row execute function public.audit_row();
drop trigger if exists touch_flag_answers on public.flag_answers;
create trigger touch_flag_answers before update on public.flag_answers
  for each row execute function public.touch_updated();

alter table public.flag_answers enable row level security;
drop policy if exists fa_read on public.flag_answers;
create policy fa_read on public.flag_answers for select to authenticated using (public.can_access_store(store_id));
drop policy if exists fa_insert on public.flag_answers;
create policy fa_insert on public.flag_answers for insert to authenticated with check (public.can_run_store(store_id));
drop policy if exists fa_update on public.flag_answers;
create policy fa_update on public.flag_answers for update to authenticated
  using (public.can_run_store(store_id)) with check (public.can_run_store(store_id));
