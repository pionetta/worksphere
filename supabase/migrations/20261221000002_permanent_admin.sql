-- Administrator tetap Worksphere (keputusan pemilik, 21 Desember 2026).
--
-- Akun rusdiaristiawan@gmail.com adalah administrator tetap: role-nya
-- tidak dapat diturunkan menjadi user, akunnya tidak dapat
-- ditangguhkan, dan baris profilnya tidak dapat dihapus — oleh admin
-- lain, lewat API, maupun lewat panel admin.
--
-- Identitas ditambatkan pada id pengguna auth akun itu
-- (68f567a5-f413-438b-b0e8-0e03beff20cf), bukan hanya string email
-- yang dapat berubah; email tetap diperiksa sebagai jangkar kedua
-- agar profil yang dibuat ulang untuk alamat itu pun langsung admin.
--
-- Trigger diberi nama awalan zz_ agar berjalan SETELAH
-- guard_profile_privileges (trigger BEFORE berjalan menurut urutan
-- nama): guard lama tetap menolak perubahan hak oleh non-admin,
-- lalu penjaga ini memaksa kembali role/is_active akun tetap.
-- Akun lain tidak tersentuh sama sekali.
--
-- Satu-satunya jalan melepas penjaga ini adalah pemilik basis data
-- sendiri (postgres/service_role menonaktifkan trigger atau
-- menghapus fungsi ini secara sadar) — tidak ada jalan dari aplikasi.

CREATE OR REPLACE FUNCTION public.permanent_admin_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  permanent_id constant uuid := '68f567a5-f413-438b-b0e8-0e03beff20cf';
  permanent_email constant text := 'rusdiaristiawan@gmail.com';
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.id = permanent_id OR lower(OLD.email) = permanent_email THEN
      RAISE EXCEPTION 'profil administrator tetap tidak dapat dihapus'
        USING ERRCODE = '42501';
    END IF;
    RETURN OLD;
  END IF;

  IF NEW.id = permanent_id
     OR lower(NEW.email) = permanent_email
     OR (TG_OP = 'UPDATE' AND OLD.id = permanent_id) THEN
    NEW.role := 'admin';
    NEW.is_active := true;
    NEW.permissions := COALESCE(NEW.permissions, '{}'::jsonb)
      || '{"attendance": true, "finance": true, "todo": true}'::jsonb;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS zz_permanent_admin_guard ON public.profiles;
CREATE TRIGGER zz_permanent_admin_guard
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.permanent_admin_guard();

DROP TRIGGER IF EXISTS zz_permanent_admin_no_delete ON public.profiles;
CREATE TRIGGER zz_permanent_admin_no_delete
  BEFORE DELETE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.permanent_admin_guard();

-- Tetapkan sekarang juga (trigger di atas memaksa nilai yang sama).
UPDATE public.profiles
SET role = 'admin',
    is_active = true,
    permissions = COALESCE(permissions, '{}'::jsonb)
      || '{"attendance": true, "finance": true, "todo": true}'::jsonb
WHERE id = '68f567a5-f413-438b-b0e8-0e03beff20cf';
