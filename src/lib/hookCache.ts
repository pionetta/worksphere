/**
 * Cache memori per sesi untuk data lokal (B9): halaman yang dibuka lagi
 * merender data terakhir seketika tanpa kedipan skeleton, sementara
 * pembacaan Dexie berjalan diam-diam di belakang. Kunci selalu memuat
 * userId agar data pengguna lain tidak pernah tampil. Dibersihkan saat
 * keluar akun.
 */
const cache = new Map<string, unknown>()

export function getHookCache<T>(key: string): T | undefined {
  return cache.get(key) as T | undefined
}

export function setHookCache<T>(key: string, value: T): void {
  cache.set(key, value)
}

export function clearHookCache(): void {
  cache.clear()
}
