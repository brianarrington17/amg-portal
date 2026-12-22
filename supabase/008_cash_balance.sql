-- 008: Daily cash balancing (replaces the Audit Sheet workbook)
-- Run once in Supabase: SQL Editor > New query > paste all > Run. Safe to run more than once.
-- Stores only what a person enters: the deposit count, plus cash the register does not know about.
-- Everything else on the page is read from sales_daily / sales_daily_detail (007).

create table if not exists public.cash_balance (
  store_id      text not null references public.stores(id),
  business_date date not null,
  -- how many of each bill or coin
  b100 integer not null default 0 check (b100 >= 0),
  b50  integer not null default 0 check (b50  >= 0),
  b20  integer not null default 0 check (b20  >= 0),
  b10  integer not null default 0 check (b10  >= 0),
  b5   integer not null default 0 check (b5   >= 0),
  b1   integer not null default 0 check (b1   >= 0),
  c25  integer not null default 0 check (c25  >= 0),
  c10  integer not null default 0 check (c10  >= 0),
  c05  integer not null default 0 check (c05  >= 0),
  c01  integer not null default 0 check (c01  >= 0),
  checks         numeric(10,2) not null default 0 check (checks >= 0),
  deposit        numeric(12,2) generated always as
    (b100*100 + b50*50 + b20*20 + b10*10 + b5*5 + b1 + c25*0.25 + c10*0.10 + c05*0.05 + c01*0.01 + checks) stored,
  -- paid outs that were not rung on the register, and charge accounts
  paid_mdse      numeric(10,2) not null default 0 check (paid_mdse   >= 0),
  paid_supply    numeric(10,2) not null default 0 check (paid_supply >= 0),
  paid_other     numeric(10,2) not null default 0 check (paid_other  >= 0),
  charge_accounts numeric(10,2) not null default 0 check (charge_accounts >= 0),
  notes          text check (char_length(notes) <= 1000),
  entered_by     uuid references public.profiles(id) default auth.uid(),
  updated_by     uuid references public.profiles(id) default auth.uid(),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  primary key (store_id, business_date)
);
create index if not exists cash_balance_date_idx on public.cash_balance (business_date);

-- Every save and change is kept in audit_log (001)
drop trigger if exists audit_cash_balance on public.cash_balance;
create trigger audit_cash_balance after insert or update or delete on public.cash_balance
  for each row execute function public.audit_row();
drop trigger if exists touch_cash_balance on public.cash_balance;
create trigger touch_cash_balance before update on public.cash_balance
  for each row execute function public.touch_updated();

-- Same access as the other store data, but not for maintenance logins; only admins delete
alter table public.cash_balance enable row level security;
drop policy if exists cb_read on public.cash_balance;
create policy cb_read on public.cash_balance for select to authenticated
  using (public.can_access_store(store_id) and public.my_role() <> 'maintenance');
drop policy if exists cb_insert on public.cash_balance;
create policy cb_insert on public.cash_balance for insert to authenticated
  with check (public.can_access_store(store_id) and public.my_role() <> 'maintenance' and business_date <= current_date);
drop policy if exists cb_update on public.cash_balance;
create policy cb_update on public.cash_balance for update to authenticated
  using (public.can_access_store(store_id) and public.my_role() <> 'maintenance')
  with check (public.can_access_store(store_id) and public.my_role() <> 'maintenance' and business_date <= current_date);
drop policy if exists cb_delete on public.cash_balance;
create policy cb_delete on public.cash_balance for delete to authenticated using (public.is_admin());
