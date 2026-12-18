-- ============================================================================
-- Migration: remaining tables + secure RLS (#21, with #28 unique guards)
-- ============================================================================
-- Production (verified 17 Dec 2026) has only 12 tables. The repo migrations
-- 20260827000002 (recurring_transactions), 20260830000001 (habits,
-- habit_logs) and 20260830000002 (wallet_members, workspaces,
-- workspace_members, tasks.workspace_id/assignee_id) were never applied
-- there, and wishlists / journal_entries never had a migration at all
-- (Dexie-only), so every sync of those entities failed at the table level.
--
-- This single migration supersedes those three for any environment that
-- has not applied them, and is safe to run in one that has: everything is
-- additive and idempotent (IF NOT EXISTS / DROP POLICY IF EXISTS), no
-- existing row is changed or deleted. It also replaces the permissive
-- member policies from 20260830000002, whose
--   FOR ALL WITH CHECK (auth.uid() = user_id OR <owner>)
-- let any authenticated user insert THEMSELVES into any workspace/wallet
-- with role='admin'/'editor' and status='accepted'.
--
-- Security model:
--   * habits, habit_logs, recurring_transactions, wishlists,
--     journal_entries: owner-only (auth.uid() = user_id). The old
--     "Admins can view all habits/habit logs" policies are dropped:
--     private data stays private even from app admins.
--   * workspaces: owner or accepted member may read; only the owner may
--     insert/delete; owner or accepted admin may update; owner_id is
--     immutable for authenticated callers (guard trigger).
--   * workspace_members / wallet_members: only the workspace/wallet
--     owner may invite (insert). The invitee may only accept/decline
--     their own pending invite, without changing role or parent
--     (guard trigger). Owner manages members; owner or the member
--     themself may delete (leave/remove).
--   * Shared wallets: accepted members may read the wallet; accepted
--     editors may update it and create/read/update/delete transactions
--     on it; viewers may read its transactions.
--   * Workspace tasks: accepted members and the assignee may read and
--     update tasks whose workspace_id points at their workspace.
--   * Membership lookups go through SECURITY DEFINER helpers with a
--     pinned search_path, so policies never recurse into each other.
--
-- Why the member INSERT policy mentions auth.uid() = user_id at all:
-- the sync engine pushes creates AND updates as upserts
-- (INSERT ... ON CONFLICT (id) DO UPDATE), and Postgres checks the
-- INSERT policy against the proposed row even when the conflict path
-- turns it into an update. An invitee accepting an invite therefore
-- needs the INSERT policy to pass for their own row. The actual
-- authorization is enforced by the guard trigger below: a non-owner
-- insert is only allowed when a pending invite row with the same id,
-- addressed to the caller, already exists and the proposed row is
-- exactly that invite being accepted/declined with its role unchanged.
-- A plain self-insert (new id, role='admin', status='accepted') has no
-- such invite and is rejected by the trigger.
--
-- NOTE on the unique indexes: in an environment where these tables
-- already exist WITH duplicate rows (e.g. two habit_logs for the same
-- day), creating the unique index will fail loudly instead of deleting
-- data. Deduplicate first, then re-run; the migration is idempotent.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Tables
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.habits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT,
    icon TEXT DEFAULT '🎯',
    color TEXT DEFAULT '#4F46E5',
    frequency TEXT NOT NULL DEFAULT 'daily' CHECK (frequency IN ('daily', 'weekly', 'custom')),
    target_days INTEGER[] DEFAULT ARRAY[1,2,3,4,5,6,7],
    target_per_day INTEGER DEFAULT 1,
    is_archived BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.habit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    habit_id UUID NOT NULL REFERENCES public.habits(id) ON DELETE CASCADE,
    completed_date DATE NOT NULL,
    count INTEGER NOT NULL DEFAULT 1,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.recurring_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    wallet_id UUID NOT NULL REFERENCES public.wallets(id) ON DELETE CASCADE,
    category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
    type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
    amount BIGINT NOT NULL CHECK (amount > 0),
    frequency TEXT NOT NULL CHECK (frequency IN ('daily', 'weekly', 'monthly', 'yearly')),
    interval_count INTEGER NOT NULL DEFAULT 1 CHECK (interval_count > 0),
    start_date DATE NOT NULL,
    end_date DATE,
    next_due_date DATE NOT NULL,
    last_processed_date DATE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    auto_record BOOLEAN NOT NULL DEFAULT TRUE,
    note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.workspaces (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.workspace_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
    user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
    role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member', 'viewer')),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
    invited_email TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.wallet_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    wallet_id UUID NOT NULL REFERENCES public.wallets(id) ON DELETE CASCADE,
    user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
    role TEXT NOT NULL DEFAULT 'editor' CHECK (role IN ('editor', 'viewer')),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
    invited_email TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.wishlists (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    estimated_price BIGINT NOT NULL DEFAULT 0 CHECK (estimated_price >= 0),
    period TEXT NOT NULL DEFAULT 'monthly' CHECK (period IN ('weekly', 'monthly', 'yearly')),
    priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('high', 'medium', 'low')),
    target_date DATE,
    url TEXT,
    note TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'achieved', 'cancelled')),
    achieved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.journal_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    content TEXT NOT NULL DEFAULT '',
    type TEXT NOT NULL DEFAULT 'note' CHECK (type IN ('note', 'achievement')),
    period TEXT NOT NULL DEFAULT 'daily' CHECK (period IN ('daily', 'weekly', 'monthly')),
    category TEXT NOT NULL DEFAULT 'work',
    icon_tag TEXT NOT NULL DEFAULT 'lightbulb',
    entry_date DATE NOT NULL DEFAULT CURRENT_DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Workspace collaboration columns on tasks (from 20260830000002).
ALTER TABLE public.tasks
    ADD COLUMN IF NOT EXISTS workspace_id UUID REFERENCES public.workspaces(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS assignee_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

-- ----------------------------------------------------------------------------
-- 2. Indexes (including the #28 natural-key unique guards)
-- ----------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_habits_user_id ON public.habits(user_id);
CREATE INDEX IF NOT EXISTS idx_habit_logs_habit_date ON public.habit_logs(habit_id, completed_date);
CREATE UNIQUE INDEX IF NOT EXISTS habit_logs_user_habit_date_unique
    ON public.habit_logs(user_id, habit_id, completed_date);

CREATE INDEX IF NOT EXISTS idx_recurring_user ON public.recurring_transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_recurring_due
    ON public.recurring_transactions(user_id, next_due_date) WHERE is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_workspaces_owner_id ON public.workspaces(owner_id);
CREATE INDEX IF NOT EXISTS idx_workspace_members_workspace_id ON public.workspace_members(workspace_id);
CREATE INDEX IF NOT EXISTS idx_workspace_members_user_id ON public.workspace_members(user_id);
CREATE INDEX IF NOT EXISTS idx_workspace_members_invited_email
    ON public.workspace_members(lower(invited_email));
CREATE UNIQUE INDEX IF NOT EXISTS workspace_members_workspace_user_unique
    ON public.workspace_members(workspace_id, user_id) WHERE user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_wallet_members_wallet_id ON public.wallet_members(wallet_id);
CREATE INDEX IF NOT EXISTS idx_wallet_members_user_id ON public.wallet_members(user_id);
CREATE INDEX IF NOT EXISTS idx_wallet_members_invited_email
    ON public.wallet_members(lower(invited_email));
CREATE UNIQUE INDEX IF NOT EXISTS wallet_members_wallet_user_unique
    ON public.wallet_members(wallet_id, user_id) WHERE user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_wishlists_user_status ON public.wishlists(user_id, status);
CREATE INDEX IF NOT EXISTS idx_journal_entries_user_date ON public.journal_entries(user_id, entry_date);

CREATE INDEX IF NOT EXISTS idx_tasks_workspace_id ON public.tasks(workspace_id);
CREATE INDEX IF NOT EXISTS idx_tasks_assignee_id ON public.tasks(assignee_id);

-- ----------------------------------------------------------------------------
-- 3. updated_at triggers
-- ----------------------------------------------------------------------------
-- The 20260830 migrations referenced update_updated_at_column(), which the
-- initial schema never defined (it defined update_updated_at()). Define it
-- here so the triggers below work in every environment.

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'habits', 'habit_logs', 'recurring_transactions', 'workspaces',
    'workspace_members', 'wallet_members', 'wishlists', 'journal_entries'
  ] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS set_%I_updated_at ON public.%I', t, t);
    EXECUTE format(
      'CREATE TRIGGER set_%I_updated_at BEFORE UPDATE ON public.%I
         FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column()', t, t);
  END LOOP;
END $$;

-- ----------------------------------------------------------------------------
-- 4. SECURITY DEFINER helpers (avoid RLS recursion between member tables,
--    workspaces/wallets, tasks and transactions)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.current_user_email()
RETURNS text
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT lower(auth.jwt() ->> 'email');
$$;

CREATE OR REPLACE FUNCTION public.is_workspace_owner(ws_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.workspaces
    WHERE id = ws_id AND owner_id = auth.uid()
  );
$$;

-- Role of the caller in a workspace, accepted members only; NULL otherwise.
CREATE OR REPLACE FUNCTION public.workspace_member_role(ws_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.workspace_members
  WHERE workspace_id = ws_id
    AND user_id = auth.uid()
    AND status = 'accepted'
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_workspace_member(ws_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.workspace_member_role(ws_id) IS NOT NULL;
$$;

CREATE OR REPLACE FUNCTION public.is_workspace_admin(ws_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_workspace_owner(ws_id)
      OR public.workspace_member_role(ws_id) = 'admin';
$$;

CREATE OR REPLACE FUNCTION public.is_wallet_owner(w_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.wallets
    WHERE id = w_id AND user_id = auth.uid()
  );
$$;

-- Role of the caller on a wallet, accepted members only; NULL otherwise.
CREATE OR REPLACE FUNCTION public.wallet_member_role(w_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.wallet_members
  WHERE wallet_id = w_id
    AND user_id = auth.uid()
    AND status = 'accepted'
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.current_user_email() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_workspace_owner(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.workspace_member_role(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_workspace_member(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_workspace_admin(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_wallet_owner(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.wallet_member_role(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.current_user_email() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_workspace_owner(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.workspace_member_role(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_workspace_member(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_workspace_admin(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_wallet_owner(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.wallet_member_role(uuid) TO authenticated;

-- ----------------------------------------------------------------------------
-- 5. Guard triggers (column/transition rules WITH CHECK cannot express)
-- ----------------------------------------------------------------------------
-- Calls with no auth.uid() (postgres, service_role) are trusted operator
-- paths and pass through, matching guard_profile_privileges() from Phase 0.

-- workspaces: owner_id immutable for authenticated callers (an accepted
-- admin must not be able to take ownership by updating the row).
CREATE OR REPLACE FUNCTION public.guard_workspace_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;
  IF NEW.owner_id IS DISTINCT FROM OLD.owner_id THEN
    RAISE EXCEPTION 'workspace owner_id cannot be changed'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_workspace_update ON public.workspaces;
CREATE TRIGGER guard_workspace_update
  BEFORE UPDATE ON public.workspaces
  FOR EACH ROW EXECUTE FUNCTION public.guard_workspace_update();

-- workspace_members: owner invites/manages; invitee may only
-- accept/decline their own pending invite with role and parent unchanged.
-- The INSERT branch exists for the sync engine's upsert-accept path (see
-- header): a non-owner insert must match an existing pending invite.
CREATE OR REPLACE FUNCTION public.guard_workspace_member_write()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  existing public.workspace_members%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF public.is_workspace_owner(NEW.workspace_id) THEN
      RETURN NEW;
    END IF;
    SELECT * INTO existing FROM public.workspace_members WHERE id = NEW.id;
    IF NOT FOUND
       OR existing.status <> 'pending'
       OR NEW.status NOT IN ('accepted', 'declined')
       OR NEW.user_id IS DISTINCT FROM auth.uid()
       OR NEW.workspace_id IS DISTINCT FROM existing.workspace_id
       OR NEW.role IS DISTINCT FROM existing.role
       OR NEW.invited_email IS DISTINCT FROM existing.invited_email
       OR (existing.user_id IS DISTINCT FROM auth.uid()
           AND lower(existing.invited_email) IS DISTINCT FROM public.current_user_email()) THEN
      RAISE EXCEPTION 'only the workspace owner may invite members'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  -- UPDATE
  IF NEW.workspace_id IS DISTINCT FROM OLD.workspace_id THEN
    RAISE EXCEPTION 'workspace_id cannot be changed'
      USING ERRCODE = '42501';
  END IF;
  IF public.is_workspace_owner(OLD.workspace_id) THEN
    RETURN NEW;
  END IF;
  IF OLD.status = 'pending'
     AND NEW.status IN ('accepted', 'declined')
     AND NEW.user_id = auth.uid()
     AND NEW.role IS NOT DISTINCT FROM OLD.role
     AND NEW.invited_email IS NOT DISTINCT FROM OLD.invited_email
     AND (OLD.user_id = auth.uid()
          OR lower(OLD.invited_email) = public.current_user_email()) THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'members may only accept or decline their own pending invite'
    USING ERRCODE = '42501';
END;
$$;

DROP TRIGGER IF EXISTS guard_workspace_member_write ON public.workspace_members;
CREATE TRIGGER guard_workspace_member_write
  BEFORE INSERT OR UPDATE ON public.workspace_members
  FOR EACH ROW EXECUTE FUNCTION public.guard_workspace_member_write();

-- wallet_members: same rules, wallet owner invites/manages.
CREATE OR REPLACE FUNCTION public.guard_wallet_member_write()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  existing public.wallet_members%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF public.is_wallet_owner(NEW.wallet_id) THEN
      RETURN NEW;
    END IF;
    SELECT * INTO existing FROM public.wallet_members WHERE id = NEW.id;
    IF NOT FOUND
       OR existing.status <> 'pending'
       OR NEW.status NOT IN ('accepted', 'declined')
       OR NEW.user_id IS DISTINCT FROM auth.uid()
       OR NEW.wallet_id IS DISTINCT FROM existing.wallet_id
       OR NEW.role IS DISTINCT FROM existing.role
       OR NEW.invited_email IS DISTINCT FROM existing.invited_email
       OR (existing.user_id IS DISTINCT FROM auth.uid()
           AND lower(existing.invited_email) IS DISTINCT FROM public.current_user_email()) THEN
      RAISE EXCEPTION 'only the wallet owner may invite members'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  -- UPDATE
  IF NEW.wallet_id IS DISTINCT FROM OLD.wallet_id THEN
    RAISE EXCEPTION 'wallet_id cannot be changed'
      USING ERRCODE = '42501';
  END IF;
  IF public.is_wallet_owner(OLD.wallet_id) THEN
    RETURN NEW;
  END IF;
  IF OLD.status = 'pending'
     AND NEW.status IN ('accepted', 'declined')
     AND NEW.user_id = auth.uid()
     AND NEW.role IS NOT DISTINCT FROM OLD.role
     AND NEW.invited_email IS NOT DISTINCT FROM OLD.invited_email
     AND (OLD.user_id = auth.uid()
          OR lower(OLD.invited_email) = public.current_user_email()) THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'members may only accept or decline their own pending invite'
    USING ERRCODE = '42501';
END;
$$;

DROP TRIGGER IF EXISTS guard_wallet_member_write ON public.wallet_members;
CREATE TRIGGER guard_wallet_member_write
  BEFORE INSERT OR UPDATE ON public.wallet_members
  FOR EACH ROW EXECUTE FUNCTION public.guard_wallet_member_write();

-- wallets: an accepted editor updating a shared wallet must not be able
-- to reassign ownership to themself.
CREATE OR REPLACE FUNCTION public.guard_wallet_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR OLD.user_id = auth.uid() THEN
    RETURN NEW;
  END IF;
  IF NEW.user_id IS DISTINCT FROM OLD.user_id THEN
    RAISE EXCEPTION 'only the wallet owner may change wallet ownership'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_wallet_update ON public.wallets;
CREATE TRIGGER guard_wallet_update
  BEFORE UPDATE ON public.wallets
  FOR EACH ROW EXECUTE FUNCTION public.guard_wallet_update();

-- transactions: an editor on a shared wallet must not reassign the
-- creator or move the transaction to another wallet.
CREATE OR REPLACE FUNCTION public.guard_transaction_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR OLD.user_id = auth.uid() THEN
    RETURN NEW;
  END IF;
  IF NEW.user_id IS DISTINCT FROM OLD.user_id
     OR NEW.wallet_id IS DISTINCT FROM OLD.wallet_id THEN
    RAISE EXCEPTION 'only the transaction creator may change its owner or wallet'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_transaction_update ON public.transactions;
CREATE TRIGGER guard_transaction_update
  BEFORE UPDATE ON public.transactions
  FOR EACH ROW EXECUTE FUNCTION public.guard_transaction_update();

-- tasks: a workspace member/assignee updating someone else's task must
-- not reassign its owner or move it to another workspace.
CREATE OR REPLACE FUNCTION public.guard_task_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR OLD.user_id = auth.uid() THEN
    RETURN NEW;
  END IF;
  IF NEW.user_id IS DISTINCT FROM OLD.user_id
     OR NEW.workspace_id IS DISTINCT FROM OLD.workspace_id THEN
    RAISE EXCEPTION 'only the task owner may change its owner or workspace'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_task_update ON public.tasks;
CREATE TRIGGER guard_task_update
  BEFORE UPDATE ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION public.guard_task_update();

-- ----------------------------------------------------------------------------
-- 6. RLS: enable everywhere, drop old permissive policies, create secure ones
-- ----------------------------------------------------------------------------

ALTER TABLE public.habits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.habit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recurring_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallet_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wishlists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.journal_entries ENABLE ROW LEVEL SECURITY;

-- Old policy names from 20260827000002 / 20260830000001 / 20260830000002.
DROP POLICY IF EXISTS "Users can view their own recurring transactions" ON public.recurring_transactions;
DROP POLICY IF EXISTS "Users can insert their own recurring transactions" ON public.recurring_transactions;
DROP POLICY IF EXISTS "Users can update their own recurring transactions" ON public.recurring_transactions;
DROP POLICY IF EXISTS "Users can delete their own recurring transactions" ON public.recurring_transactions;
DROP POLICY IF EXISTS "Users can manage their own habits" ON public.habits;
DROP POLICY IF EXISTS "Admins can view all habits" ON public.habits;
DROP POLICY IF EXISTS "Users can manage their own habit logs" ON public.habit_logs;
DROP POLICY IF EXISTS "Admins can view all habit logs" ON public.habit_logs;
DROP POLICY IF EXISTS "Wallet members accessible by wallet owner or member" ON public.wallet_members;
DROP POLICY IF EXISTS "Workspaces viewable and editable by owner or members" ON public.workspaces;
DROP POLICY IF EXISTS "Workspace members viewable by workspace owner or member" ON public.workspace_members;

-- Own-only tables -------------------------------------------------------------
-- (drop-then-create keeps this migration re-runnable)

DROP POLICY IF EXISTS "Habits own only" ON public.habits;
CREATE POLICY "Habits own only" ON public.habits
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Habit logs own only" ON public.habit_logs;
CREATE POLICY "Habit logs own only" ON public.habit_logs
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Recurring transactions own only" ON public.recurring_transactions;
CREATE POLICY "Recurring transactions own only" ON public.recurring_transactions
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Wishlists own only" ON public.wishlists;
CREATE POLICY "Wishlists own only" ON public.wishlists
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Journal entries own only" ON public.journal_entries;
CREATE POLICY "Journal entries own only" ON public.journal_entries
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Workspaces ------------------------------------------------------------------

DROP POLICY IF EXISTS "Workspaces select owner or accepted member" ON public.workspaces;
CREATE POLICY "Workspaces select owner or accepted member" ON public.workspaces
  FOR SELECT TO authenticated
  USING (auth.uid() = owner_id OR public.is_workspace_member(id));

DROP POLICY IF EXISTS "Workspaces insert owner" ON public.workspaces;
CREATE POLICY "Workspaces insert owner" ON public.workspaces
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = owner_id);

DROP POLICY IF EXISTS "Workspaces update owner or admin" ON public.workspaces;
CREATE POLICY "Workspaces update owner or admin" ON public.workspaces
  FOR UPDATE TO authenticated
  USING (public.is_workspace_admin(id))
  WITH CHECK (public.is_workspace_admin(id));

DROP POLICY IF EXISTS "Workspaces delete owner" ON public.workspaces;
CREATE POLICY "Workspaces delete owner" ON public.workspaces
  FOR DELETE TO authenticated
  USING (auth.uid() = owner_id);

-- Workspace members -----------------------------------------------------------
-- INSERT: owner invites. The auth.uid() = user_id arm exists only so the
-- sync engine's upsert-accept passes the INSERT policy check; the guard
-- trigger rejects any non-owner insert that is not an accept/decline of
-- an existing pending invite addressed to the caller.

DROP POLICY IF EXISTS "Workspace members select owner self or member" ON public.workspace_members;
CREATE POLICY "Workspace members select owner self or member" ON public.workspace_members
  FOR SELECT TO authenticated
  USING (
    public.is_workspace_owner(workspace_id)
    OR user_id = auth.uid()
    OR lower(invited_email) = public.current_user_email()
    OR public.is_workspace_member(workspace_id)
  );

DROP POLICY IF EXISTS "Workspace members insert owner invite" ON public.workspace_members;
CREATE POLICY "Workspace members insert owner invite" ON public.workspace_members
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_workspace_owner(workspace_id)
    OR user_id = auth.uid()
  );

DROP POLICY IF EXISTS "Workspace members update owner or invitee" ON public.workspace_members;
CREATE POLICY "Workspace members update owner or invitee" ON public.workspace_members
  FOR UPDATE TO authenticated
  USING (
    public.is_workspace_owner(workspace_id)
    OR user_id = auth.uid()
    OR lower(invited_email) = public.current_user_email()
  )
  WITH CHECK (
    public.is_workspace_owner(workspace_id)
    OR user_id = auth.uid()
  );

DROP POLICY IF EXISTS "Workspace members delete owner or self" ON public.workspace_members;
CREATE POLICY "Workspace members delete owner or self" ON public.workspace_members
  FOR DELETE TO authenticated
  USING (
    public.is_workspace_owner(workspace_id)
    OR user_id = auth.uid()
  );

-- Wallet members --------------------------------------------------------------

DROP POLICY IF EXISTS "Wallet members select owner self or member" ON public.wallet_members;
CREATE POLICY "Wallet members select owner self or member" ON public.wallet_members
  FOR SELECT TO authenticated
  USING (
    public.is_wallet_owner(wallet_id)
    OR user_id = auth.uid()
    OR lower(invited_email) = public.current_user_email()
    OR public.wallet_member_role(wallet_id) IS NOT NULL
  );

DROP POLICY IF EXISTS "Wallet members insert owner invite" ON public.wallet_members;
CREATE POLICY "Wallet members insert owner invite" ON public.wallet_members
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_wallet_owner(wallet_id)
    OR user_id = auth.uid()
  );

DROP POLICY IF EXISTS "Wallet members update owner or invitee" ON public.wallet_members;
CREATE POLICY "Wallet members update owner or invitee" ON public.wallet_members
  FOR UPDATE TO authenticated
  USING (
    public.is_wallet_owner(wallet_id)
    OR user_id = auth.uid()
    OR lower(invited_email) = public.current_user_email()
  )
  WITH CHECK (
    public.is_wallet_owner(wallet_id)
    OR user_id = auth.uid()
  );

DROP POLICY IF EXISTS "Wallet members delete owner or self" ON public.wallet_members;
CREATE POLICY "Wallet members delete owner or self" ON public.wallet_members
  FOR DELETE TO authenticated
  USING (
    public.is_wallet_owner(wallet_id)
    OR user_id = auth.uid()
  );

-- Shared wallet access (additive: these OR with the existing own-wallet
-- policies from the initial schema, which stay untouched) --------------------

DROP POLICY IF EXISTS "Wallets select accepted member" ON public.wallets;
CREATE POLICY "Wallets select accepted member" ON public.wallets
  FOR SELECT TO authenticated
  USING (public.wallet_member_role(id) IS NOT NULL);

DROP POLICY IF EXISTS "Wallets update accepted editor" ON public.wallets;
CREATE POLICY "Wallets update accepted editor" ON public.wallets
  FOR UPDATE TO authenticated
  USING (public.wallet_member_role(id) = 'editor')
  WITH CHECK (public.wallet_member_role(id) = 'editor');

DROP POLICY IF EXISTS "Transactions select wallet member" ON public.transactions;
CREATE POLICY "Transactions select wallet member" ON public.transactions
  FOR SELECT TO authenticated
  USING (public.wallet_member_role(wallet_id) IS NOT NULL);

DROP POLICY IF EXISTS "Transactions insert wallet editor" ON public.transactions;
CREATE POLICY "Transactions insert wallet editor" ON public.transactions
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND public.wallet_member_role(wallet_id) = 'editor'
  );

DROP POLICY IF EXISTS "Transactions update wallet editor" ON public.transactions;
CREATE POLICY "Transactions update wallet editor" ON public.transactions
  FOR UPDATE TO authenticated
  USING (public.wallet_member_role(wallet_id) = 'editor')
  WITH CHECK (public.wallet_member_role(wallet_id) = 'editor');

DROP POLICY IF EXISTS "Transactions delete wallet editor" ON public.transactions;
CREATE POLICY "Transactions delete wallet editor" ON public.transactions
  FOR DELETE TO authenticated
  USING (public.wallet_member_role(wallet_id) = 'editor');

-- Workspace tasks (additive over the existing own-task policies) --------------

DROP POLICY IF EXISTS "Tasks select workspace member or assignee" ON public.tasks;
CREATE POLICY "Tasks select workspace member or assignee" ON public.tasks
  FOR SELECT TO authenticated
  USING (
    assignee_id = auth.uid()
    OR (workspace_id IS NOT NULL AND public.is_workspace_member(workspace_id))
  );

DROP POLICY IF EXISTS "Tasks update workspace member or assignee" ON public.tasks;
CREATE POLICY "Tasks update workspace member or assignee" ON public.tasks
  FOR UPDATE TO authenticated
  USING (
    assignee_id = auth.uid()
    OR (workspace_id IS NOT NULL AND public.is_workspace_member(workspace_id))
  )
  WITH CHECK (
    assignee_id = auth.uid()
    OR (workspace_id IS NOT NULL AND public.is_workspace_member(workspace_id))
  );

-- ----------------------------------------------------------------------------
-- 7. Realtime publication (guarded; safe when already added / no publication)
-- ----------------------------------------------------------------------------

DO $$
DECLARE
  t text;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH t IN ARRAY ARRAY[
      'habits', 'habit_logs', 'recurring_transactions', 'workspaces',
      'workspace_members', 'wallet_members', 'wishlists', 'journal_entries'
    ] LOOP
      IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime'
          AND schemaname = 'public'
          AND tablename = t
      ) THEN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
      END IF;
      EXECUTE format('ALTER TABLE public.%I REPLICA IDENTITY FULL', t);
    END LOOP;
  END IF;
END $$;
