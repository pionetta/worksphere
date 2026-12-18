import { db } from '@/lib/db'
import { todayLocalISO } from '@/utils/date'

/**
 * A2 — Ekspor dan cadangan data mandiri.
 *
 * Mengumpulkan seluruh data lokal milik pengguna (Dexie) menjadi satu
 * berkas JSON bertanggal yang bisa diunduh dari profil. Murni baca:
 * tidak mengubah data lokal maupun server, dan tidak menyertakan token,
 * kata sandi, antrean sync, atau data pengguna lain. Baris bersama dari
 * workspace/dompet bersama yang pemiliknya pengguna lain tidak ikut —
 * hanya baris dengan user_id pengguna ini.
 */

export const EXPORT_FORMAT = 'worksphere-data-export'
export const EXPORT_VERSION = 1

export interface WorksphereDataExport {
  format: typeof EXPORT_FORMAT
  version: number
  exported_at: string
  user_id: string
  note: string
  counts: Record<string, number>
  data: Record<string, unknown[]>
}

/** Entitas yang diekspor, semuanya disaring per user_id. */
const EXPORT_TABLES = [
  'members',
  'attendance',
  'wallets',
  'categories',
  'transactions',
  'budgets',
  'savings_goals',
  'debts',
  'recurring_transactions',
  'tasks',
  'subtasks',
  'habits',
  'habit_logs',
  'wishlists',
  'journal_entries',
  'transaction_templates',
] as const

export function exportFilename(date = new Date()): string {
  return `worksphere-data-${todayLocalISO(date)}.json`
}

export async function buildDataExport(
  userId: string,
  now = new Date(),
): Promise<WorksphereDataExport> {
  const data: Record<string, unknown[]> = {}
  const counts: Record<string, number> = {}

  // Bertahap per entitas agar berkas besar tidak menahan UI sekaligus.
  for (const table of EXPORT_TABLES) {
    const rows = await db
      .table(table)
      .where('user_id')
      .equals(userId)
      .toArray()
    data[table] = rows
    counts[table] = rows.length
  }

  return {
    format: EXPORT_FORMAT,
    version: EXPORT_VERSION,
    exported_at: now.toISOString(),
    user_id: userId,
    note:
      'Cadangan data Worksphere milik pengguna ini saja. Data pengguna lain ' +
      'dari workspace/dompet bersama tidak disertakan. Berkas ini tidak ' +
      'berisi kata sandi atau token.',
    counts,
    data,
  }
}

/** Bangun ekspor lalu unduh sebagai satu berkas JSON. */
export async function downloadDataExport(userId: string): Promise<string> {
  const payload = await buildDataExport(userId)
  const filename = exportFilename()
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json',
  })
  const url = URL.createObjectURL(blob)
  try {
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    document.body.appendChild(a)
    a.click()
    a.remove()
  } finally {
    URL.revokeObjectURL(url)
  }
  return filename
}
