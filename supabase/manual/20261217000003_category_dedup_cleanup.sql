-- MANUAL cleanup: duplicate categories (found live 17 Dec 2026: one account
-- had 65 categories with many repeated names from repeated default seeding).
--
-- DO NOT apply automatically. Run by hand in the Supabase SQL editor after
-- reviewing the preview query in step 0. Idempotent: running it twice is a
-- no-op the second time. It never deletes a category that still has
-- transactions pointing at it without first repointing them, and it keeps
-- the oldest row of each duplicate group.
--
-- Step 0 (preview only, run first and eyeball the result):
--   select user_id, lower(name) as name, type, count(*) as copies
--   from public.categories
--   group by user_id, lower(name), type
--   having count(*) > 1
--   order by copies desc;

begin;

-- Map every duplicate category to the keeper (oldest created_at, id as
-- tiebreaker) within its user + lower(name) + type group.
create temporary table category_dedup_map on commit drop as
with ranked as (
  select
    id,
    first_value(id) over (
      partition by user_id, lower(name), type
      order by created_at asc, id asc
    ) as keeper_id,
    row_number() over (
      partition by user_id, lower(name), type
      order by created_at asc, id asc
    ) as rn
  from public.categories
)
select id as duplicate_id, keeper_id
from ranked
where rn > 1;

-- Repoint dependent rows to the keeper before deleting anything.
update public.transactions t
set category_id = m.keeper_id
from category_dedup_map m
where t.category_id = m.duplicate_id;

update public.budgets b
set category_id = m.keeper_id
from category_dedup_map m
where b.category_id = m.duplicate_id;

-- If recurring_transactions exists in this environment, repoint it too.
do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'recurring_transactions'
  ) then
    execute '
      update public.recurring_transactions r
      set category_id = m.keeper_id
      from category_dedup_map m
      where r.category_id = m.duplicate_id';
  end if;
end $$;

-- Now the duplicates have no dependents left; delete only those rows.
delete from public.categories c
using category_dedup_map m
where c.id = m.duplicate_id;

commit;

-- Step last (separate, after verifying the cleanup): prevent recurrence.
--   create unique index if not exists categories_user_name_type_unique
--     on public.categories (user_id, lower(name), type);
