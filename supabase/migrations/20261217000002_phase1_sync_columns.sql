-- Phase 1 (#20): columns the app genuinely uses but production lacks.
-- Debt installment tracking and task timeframe were local-only, so every
-- debt sync and task update carrying them was rejected by PostgREST.
-- Additive only: no existing data is changed or removed.

alter table public.debts
  add column if not exists group_name text,
  add column if not exists is_installment boolean not null default false,
  add column if not exists is_flexible_installment boolean not null default false,
  add column if not exists installment_count integer,
  add column if not exists installment_paid_count integer,
  add column if not exists installment_amount bigint,
  add column if not exists installment_schedule jsonb,
  add column if not exists current_bill_amount bigint,
  add column if not exists installment_due_day integer;

alter table public.tasks
  add column if not exists timeframe text;

-- Duplicate-category guard (#28 partial): one category per user+name+type.
-- NOTE: creating this unique index will FAIL while duplicates exist.
-- Run the separate cleanup script first (see
-- supabase/manual/20261217000003_category_dedup_cleanup.sql), verify, then
-- apply this index. It is intentionally left commented out of the automatic
-- migration path so applying this file can never fail or delete data.
--
-- create unique index if not exists categories_user_name_type_unique
--   on public.categories (user_id, lower(name), type);
