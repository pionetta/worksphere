/**
 * Administrator tetap Worksphere (keputusan pemilik, 21 Desember 2026).
 *
 * Penjaga sebenarnya ada di basis data (migrasi
 * 20261221000002_permanent_admin.sql): trigger memaksa role admin dan
 * is_active untuk akun ini serta menolak penghapusan profilnya.
 * Konstanta di sini hanya agar panel admin tidak menawarkan tindakan
 * yang pasti ditolak server.
 */
export const PERMANENT_ADMIN_ID = '68f567a5-f413-438b-b0e8-0e03beff20cf'
export const PERMANENT_ADMIN_EMAIL = 'rusdiaristiawan@gmail.com'

export function isPermanentAdmin(profile: { id?: string; email?: string | null }): boolean {
  return (
    profile.id === PERMANENT_ADMIN_ID ||
    profile.email?.toLowerCase() === PERMANENT_ADMIN_EMAIL
  )
}
