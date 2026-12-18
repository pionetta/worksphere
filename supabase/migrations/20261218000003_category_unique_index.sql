-- Activated 18 Dec 2026 after manual category dedup (117 -> 65 rows,
-- zero duplicate groups). Prevents duplicate default seeding per user.
create unique index if not exists categories_user_name_type_unique
  on public.categories (user_id, lower(name), type);
