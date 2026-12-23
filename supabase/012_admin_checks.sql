-- 012: Company admins can check off items and answer flags too, saved under their own name.
-- Run once in Supabase: SQL Editor > New query > paste all > Run. Safe to run more than once.
create or replace function public.can_run_store(s text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() in ('company_admin','general_manager','assistant_manager','multi_unit_leader'), false) and public.can_access_store(s)
$$;
