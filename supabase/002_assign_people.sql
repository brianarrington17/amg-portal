-- AMG Portal: give people their tier and stores
-- 1) Invite each person first: Authentication > Users > Invite user (their email).
-- 2) Replace the emails below, then run this in the SQL Editor. Re-run any time; it only adds.

-- Company access (all stores): Brian and the Support Center Team
update public.profiles set role = 'company_admin'
where lower(email) in (lower('BRIAN_EMAIL_HERE'));      -- add Support Center emails, comma-separated

-- Multi-unit leaders
update public.profiles set role = 'multi_unit_leader'
where lower(email) in (lower('ERIN_EMAIL_HERE'), lower('PAT_EMAIL_HERE'));

insert into public.store_access (user_id, store_id)
select p.id, s.store_id
from public.profiles p
join (values
  ('ERIN_EMAIL_HERE','dq17599'), ('ERIN_EMAIL_HERE','boj516'), ('ERIN_EMAIL_HERE','boj649'), ('ERIN_EMAIL_HERE','aei'),
  ('PAT_EMAIL_HERE','dq17490'),  ('PAT_EMAIL_HERE','dq19324'), ('PAT_EMAIL_HERE','dq18968'), ('PAT_EMAIL_HERE','boj1031')
) as s(email, store_id) on lower(p.email) = lower(s.email)
on conflict do nothing;

-- GMs and Assistant Managers: one line per person (role, store)
-- Example: ('gm.ferrum@example.com','general_manager','dq18968')
with people(email, role, store_id) as (values
  ('GM_EMAIL_HERE','general_manager','dq17490')
)
, upd as (
  update public.profiles p set role = people.role::public.app_role
  from people where lower(p.email) = lower(people.email)
  returning p.id, p.email
)
insert into public.store_access (user_id, store_id)
select upd.id, people.store_id from upd join people on lower(upd.email) = lower(people.email)
on conflict do nothing;

-- To remove someone's access when they leave:
--   update public.profiles set active = false where lower(email) = lower('THEIR_EMAIL');
