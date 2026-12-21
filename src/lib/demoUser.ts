// Identitas pengguna demo tetap. Modul daun tanpa dependensi agar bisa
// dipakai lapisan sinkronisasi tanpa menarik klien Supabase/auth.

/** ID pengguna demo tetap (data contoh, hanya tersimpan di perangkat). */
export const DEMO_USER_ID = '00000000-0000-4000-8000-000000000001'

/** True bila userId adalah pengguna demo tetap. */
export function isDemoUserId(userId: string | null | undefined): boolean {
  return userId === DEMO_USER_ID
}
