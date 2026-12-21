-- =============================================
-- Migration: penangguhan akun ditegakkan di RLS (bug #14)
-- Keputusan Tuan 21 Des 2026: "Tutup penangguhan di RLS server".
--
-- Sebelumnya profiles.is_active = false hanya mengunci tampilan
-- (PermissionGuard di klien). Kebijakan RLS data-sendiri dan akses
-- bersama (workspace/wallet) tidak memeriksa is_active, sehingga
-- pengguna tertangguh masih bisa membaca/menulis datanya lewat API
-- Supabase langsung dengan tokennya sendiri.
--
-- Pendekatan: kebijakan RESTRICTIVE tambahan. Postgres meng-AND-kan
-- kebijakan restrictive dengan gabungan (OR) kebijakan permissive
-- yang sudah ada, jadi seluruh kebijakan lama dari migrasi
-- 20260818 (data-sendiri), 20260823 (debts), 20261218 (habits,
-- recurring, wishlist, journal, workspaces, wallet/workspace
-- members, dompet bersama, tugas workspace) dan 20261218000004
-- (undangan pending) tetap utuh dan kini semuanya mensyaratkan
-- akun aktif. Tidak ada nama kebijakan lama yang perlu ditebak
-- atau ditulis ulang.
--
-- Pengecualian yang disengaja:
-- * profiles SELECT/INSERT tidak dibatasi: pengguna tertangguh
--   tetap bisa membaca profilnya sendiri (aplikasi menampilkan
--   layar tertangguh dan mendeteksi pengaktifan kembali lewat
--   realtime), admin aktif tetap bisa membaca/mengaktifkan semua
--   profil, dan pendaftaran/profil baru tidak terhalang.
-- * profiles UPDATE dibatasi akun aktif: pengguna tertangguh
--   tidak bisa mengubah profilnya; admin yang mengaktifkan
--   kembali adalah akun aktif sehingga lolos. Penjaga kolom
--   istimewa (guard_profile_privileges) tetap berlaku.
-- * service_role/postgres melewati RLS seperti biasa (jalur
--   bootstrap dan pemeliharaan tidak berubah).
--
-- Aditif dan idempoten: aman dijalankan ulang. Tidak mengubah
-- data apa pun.
-- =============================================

-- Helper: apakah pemanggil akun aktif? SECURITY DEFINER agar
-- pencarian profil tidak tunduk pada RLS profiles (menghindari
-- rekursi), pola yang sama dengan public.is_admin().
-- Pengguna tanpa baris profil dianggap tidak aktif untuk tabel
-- data; klien membuat profil (ensureUserProfile) sebelum
-- sinkronisasi berjalan, dan INSERT profil sendiri tidak dibatasi
-- kebijakan ini.
CREATE OR REPLACE FUNCTION public.is_active_user()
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
      AND is_active = true
  );
$$;

REVOKE ALL ON FUNCTION public.is_active_user() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_active_user() TO authenticated;

-- Kebijakan restrictive untuk seluruh tabel data pengguna
-- (19 dari 20 tabel public; profiles ditangani terpisah di bawah).
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'members', 'attendance', 'wallets', 'categories', 'transactions',
    'budgets', 'savings_goals', 'tasks', 'subtasks', 'sync_queue',
    'debts', 'recurring_transactions', 'habits', 'habit_logs',
    'workspaces', 'workspace_members', 'wallet_members',
    'wishlists', 'journal_entries'
  ] LOOP
    EXECUTE format(
      'DROP POLICY IF EXISTS "Active account required" ON public.%I', t
    );
    EXECUTE format(
      'CREATE POLICY "Active account required" ON public.%I '
      'AS RESTRICTIVE FOR ALL TO authenticated '
      'USING (public.is_active_user()) '
      'WITH CHECK (public.is_active_user())', t
    );
  END LOOP;
END $$;

-- profiles: hanya UPDATE yang mensyaratkan akun aktif.
DROP POLICY IF EXISTS "Active account required for profile update"
  ON public.profiles;
CREATE POLICY "Active account required for profile update"
  ON public.profiles
  AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (public.is_active_user())
  WITH CHECK (public.is_active_user());

-- =============================================
-- Verifikasi baca-saja (jalankan manual saat gerbang migrasi,
-- lihat docs/VERIFIKASI-PENANGGUHAN-RLS.md):
--
-- 1. Kebijakan restrictive terpasang di 19 tabel data + profiles:
--    SELECT tablename, policyname, permissive, cmd
--    FROM pg_policies
--    WHERE schemaname = 'public'
--      AND policyname LIKE 'Active account required%'
--    ORDER BY tablename;
--    -- Harus 20 baris: 19 x RESTRICTIVE/ALL + profiles UPDATE.
--
-- 2. Fungsi pembantu ada dan hanya authenticated yang bisa eksekusi:
--    SELECT proname, prosecdef FROM pg_proc
--    WHERE proname IN ('is_admin', 'is_active_user');
-- =============================================
