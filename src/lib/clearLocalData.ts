import { db } from '@/lib/db'

// ─── Logout local-data wipe (#25) ─────────────────────────────────────────────
// Signing out must not leave the previous user's data, sync queue, cached
// responses, or workspace selection behind for the next person on this
// device. Cloud data is untouched; it re-pulls on next sign-in.

const PRESERVED_LOCAL_STORAGE_KEYS = new Set(['worksphere-theme'])

export async function clearLocalUserData(): Promise<void> {
  // 1. Every Dexie table, including sync_queue and profiles.
  await db.transaction('rw', db.tables, async () => {
    for (const table of db.tables) {
      await table.clear()
    }
  })

  // 2. Cache Storage: authenticated API responses and app-shell caches.
  if (typeof caches !== 'undefined') {
    try {
      const keys = await caches.keys()
      await Promise.all(keys.map(key => caches.delete(key)))
    } catch {
      // Cache API unavailable; nothing else to do.
    }
  }

  // 3. localStorage/sessionStorage app keys (theme preference is kept).
  try {
    const toRemove: string[] = []
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key && key.startsWith('worksphere') && !PRESERVED_LOCAL_STORAGE_KEYS.has(key)) {
        toRemove.push(key)
      }
    }
    toRemove.forEach(key => localStorage.removeItem(key))
    sessionStorage.clear()
  } catch {
    // Storage unavailable (private mode etc.).
  }
}
