-- Pending invitees may read the parent workspace/wallet row they are
-- invited to, so the invitation banner can show its name before they
-- accept. Additive and re-runnable; SELECT only, no write access.
--
-- Scope is deliberately narrow: the invite must be status='pending'
-- and its invited_email must match the caller's JWT email
-- (case-insensitive via current_user_email()). Accepted members keep
-- their existing access; declined/expired invites grant nothing.
-- Only the parent row itself becomes readable — tasks, transactions
-- and fellow members stay behind their accepted-member policies.

-- ----------------------------------------------------------------------------
-- SECURITY DEFINER helpers (avoid RLS recursion: workspaces policy reads
-- workspace_members, whose policy reads workspaces via is_workspace_owner)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.has_pending_workspace_invite(ws_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.workspace_members
    WHERE workspace_id = ws_id
      AND status = 'pending'
      AND lower(invited_email) = public.current_user_email()
  );
$$;

CREATE OR REPLACE FUNCTION public.has_pending_wallet_invite(w_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.wallet_members
    WHERE wallet_id = w_id
      AND status = 'pending'
      AND lower(invited_email) = public.current_user_email()
  );
$$;

REVOKE ALL ON FUNCTION public.has_pending_workspace_invite(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.has_pending_wallet_invite(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_pending_workspace_invite(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_pending_wallet_invite(uuid) TO authenticated;

-- ----------------------------------------------------------------------------
-- SELECT policies (OR with the existing owner/accepted-member policies)
-- ----------------------------------------------------------------------------

DROP POLICY IF EXISTS "Workspaces select pending invitee" ON public.workspaces;
CREATE POLICY "Workspaces select pending invitee" ON public.workspaces
  FOR SELECT TO authenticated
  USING (public.has_pending_workspace_invite(id));

DROP POLICY IF EXISTS "Wallets select pending invitee" ON public.wallets;
CREATE POLICY "Wallets select pending invitee" ON public.wallets
  FOR SELECT TO authenticated
  USING (public.has_pending_wallet_invite(id));
