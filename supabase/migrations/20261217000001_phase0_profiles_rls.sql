-- =============================================
-- Migration: Phase 0 security fix (issue #18)
-- profiles RLS: own-or-admin read, no self-promotion.
--
-- Replaces the permissive policies from
-- 20260827000000_add_rbac_and_admin_policies.sql, which let every
-- authenticated user read all profiles and update their own row
-- (including role) without any WITH CHECK restriction.
--
-- Admin is determined only by profiles.role = 'admin' through a
-- SECURITY DEFINER helper, never by a hardcoded email. The owner's
-- existing profile already has role 'admin' (set by the 20260827
-- migration), so no bootstrap is needed in production. If a fresh
-- environment has no admin yet, promote one once as postgres /
-- service_role (auth.uid() is null there and the guard below does
-- not apply):
--   UPDATE public.profiles SET role = 'admin' WHERE email = '<owner>';
-- =============================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Helper: is the caller an active admin? SECURITY DEFINER so the
-- lookup itself is not subject to profiles RLS (avoids recursion).
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role = 'admin'
      AND is_active = true
  );
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

-- Drop every known profiles policy from earlier migrations.
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
DROP POLICY IF EXISTS "Admins can view all profiles or users view own" ON public.profiles;
DROP POLICY IF EXISTS "Allow authenticated users to read profiles" ON public.profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
DROP POLICY IF EXISTS "Admins can update all profiles or users update own" ON public.profiles;
DROP POLICY IF EXISTS "Allow users update own or admin update all" ON public.profiles;
DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
DROP POLICY IF EXISTS "Allow authenticated insert profile" ON public.profiles;
DROP POLICY IF EXISTS "Profiles select own or admin" ON public.profiles;
DROP POLICY IF EXISTS "Profiles insert own as user or admin" ON public.profiles;
DROP POLICY IF EXISTS "Profiles update own or admin" ON public.profiles;

-- SELECT: own profile, or any profile for admins.
CREATE POLICY "Profiles select own or admin" ON public.profiles
  FOR SELECT TO authenticated
  USING (auth.uid() = id OR public.is_admin());

-- INSERT: own profile only, always as plain user; admins may insert any.
CREATE POLICY "Profiles insert own as user or admin" ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK (
    (auth.uid() = id AND role = 'user')
    OR public.is_admin()
  );

-- UPDATE: own profile, or any profile for admins. Column-level
-- protection (role/permissions/is_active) is enforced by the guard
-- trigger below, because WITH CHECK cannot compare OLD and NEW.
CREATE POLICY "Profiles update own or admin" ON public.profiles
  FOR UPDATE TO authenticated
  USING (auth.uid() = id OR public.is_admin())
  WITH CHECK (auth.uid() = id OR public.is_admin());

-- No DELETE policy: deletes stay denied for authenticated users.

-- Guard trigger: non-admin callers may not change privileged columns.
-- Runs for INSERT and UPDATE. Calls with no auth.uid() (postgres,
-- service_role, the handle_new_user trigger) are trusted bootstrap
-- paths and pass through.
CREATE OR REPLACE FUNCTION public.guard_profile_privileges()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR public.is_admin() THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.role <> 'user' THEN
      RAISE EXCEPTION 'role must be user on self-insert'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  -- UPDATE by a non-admin: privileged columns are immutable.
  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.email IS DISTINCT FROM OLD.email
     OR NEW.role IS DISTINCT FROM OLD.role
     OR NEW.permissions IS DISTINCT FROM OLD.permissions
     OR NEW.is_active IS DISTINCT FROM OLD.is_active THEN
    RAISE EXCEPTION 'only an admin may change id, email, role, permissions, or is_active'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_profile_privileges ON public.profiles;
CREATE TRIGGER guard_profile_privileges
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_profile_privileges();
