-- #33 server unique key for recurring-generated transactions.
-- Additive and idempotent. The new column is null for every existing and
-- manual transaction, and the partial index only covers non-null keys,
-- so existing rows can never collide when this is applied. Two devices
-- processing the same due occurrence generate the same deterministic key
-- (recurring:<recurring_id>:<scheduled_date>); the second upsert hits
-- 23505 and the client's #28 conflict path adopts the surviving row.
alter table public.transactions
  add column if not exists recurring_occurrence_key text;

create unique index if not exists transactions_recurring_occurrence_key_idx
  on public.transactions (user_id, recurring_occurrence_key)
  where recurring_occurrence_key is not null;
