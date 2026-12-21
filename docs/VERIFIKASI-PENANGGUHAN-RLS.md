# Verifikasi Penangguhan Akun di RLS (bug #14)

Migrasi: `supabase/migrations/20261221000001_suspension_rls.sql`

Migrasi ini **belum diterapkan** saat dokumen ditulis. Terapkan hanya
pada gerbang migrasi dengan persetujuan Tuan, dengan hitungan data
sebelum/sesudah seperti migrasi sebelumnya (profiles, transactions,
wallets, tasks, attendance, debts, categories). Migrasi tidak
mengubah data; hitungan harus identik.

## Cara membuktikan penangguhan bekerja

Jalankan di SQL editor Supabase (peran postgres). Seluruh pengujian
dibungkus transaksi yang di-`ROLLBACK`, jadi tidak ada data berubah.
Ganti `<uuid-tertangguh>` dengan id pengguna uji yang
`profiles.is_active = false`, `<uuid-aktif>` pengguna aktif biasa,
dan `<uuid-admin>` admin aktif.

### 1. Kebijakan terpasang

```sql
SELECT tablename, policyname, permissive, cmd
FROM pg_policies
WHERE schemaname = 'public'
  AND policyname LIKE 'Active account required%'
ORDER BY tablename;
-- Harus 20 baris: 19 tabel data (RESTRICTIVE, ALL)
-- + profiles (RESTRICTIVE, UPDATE).
```

### 2. Pengguna tertangguh ditolak di tabel data, profil sendiri terbaca

```sql
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims',
  json_build_object('sub', '<uuid-tertangguh>', 'role', 'authenticated')::text,
  true);

SELECT public.is_active_user();            -- harus false
SELECT count(*) FROM public.transactions;  -- harus 0 (bukan error)
SELECT count(*) FROM public.tasks;         -- harus 0
SELECT count(*) FROM public.wallets;       -- harus 0
SELECT id, is_active FROM public.profiles
WHERE id = '<uuid-tertangguh>';            -- harus 1 baris, is_active false

-- Tulis harus ditolak RLS (error 42501):
INSERT INTO public.tasks (user_id, title)
VALUES ('<uuid-tertangguh>', 'uji penangguhan');
ROLLBACK;
```

Catatan: INSERT di atas mengakhiri transaksi dengan error; itu bukti
penolakan yang dicari. Jalankan SELECT-nya lebih dulu, INSERT terakhir.

### 3. Pengguna aktif dan admin tetap bisa

```sql
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims',
  json_build_object('sub', '<uuid-aktif>', 'role', 'authenticated')::text,
  true);
SELECT public.is_active_user();            -- harus true
SELECT count(*) FROM public.transactions;  -- data sendiri terlihat
ROLLBACK;

BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims',
  json_build_object('sub', '<uuid-admin>', 'role', 'authenticated')::text,
  true);
SELECT public.is_admin(), public.is_active_user();  -- true, true
-- Admin mengaktifkan kembali pengguna tertangguh:
UPDATE public.profiles SET is_active = true
WHERE id = '<uuid-tertangguh>';            -- harus UPDATE 1
ROLLBACK;
```

### 4. Pendaftaran tidak terhalang

Pengguna baru (belum punya baris profil) tetap bisa INSERT profilnya
sendiri sebagai `role = 'user'` — kebijakan restrictive profiles
hanya untuk UPDATE. Setelah profil terbuat (`is_active` bawaan
`true`), tabel data terbuka seperti biasa.

## Perilaku klien

Pengguna tertangguh melihat layar "Akun Ditangguhkan" dari
`PermissionGuard`; `AppLayout` tidak menjalankan sinkronisasi,
pull, realtime data, atau pengingat selama tertangguh, jadi tidak
ada toast gagal berulang. Saluran realtime profil tetap hidup,
sehingga pengaktifan kembali oleh admin terdeteksi tanpa muat ulang.
