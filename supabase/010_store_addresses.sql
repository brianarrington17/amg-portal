-- 010: Show each store's street address under its name
-- Run once in Supabase: SQL Editor > New query > paste all > Run. Safe to run more than once.
update public.stores as s
set location = a.address
from (values
  ('dq17490', '995 Franklin Street, Rocky Mount, VA'),
  ('dq17599', '20430 Virgil H. Goode Hwy, Rocky Mount, VA'),
  ('dq18968', '9737 Franklin Street, Ferrum, VA'),
  ('dq19324', '2909 Riverside Drive, Danville, VA'),
  ('boj516',  '20430 Virgil H. Goode Hwy, Rocky Mount, VA'),
  ('boj649',  '30 Market Place Drive, Rocky Mount, VA'),
  ('boj1031', '49 Lakewatch Center Drive, Moneta, VA'),
  ('aei',     '20430 Virgil H. Goode Hwy, Rocky Mount, VA')
) as a(id, address)
where s.id = a.id;

select name, location from public.stores order by brand, id;
