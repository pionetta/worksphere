import { db } from '@/lib/db'
import { formatCurrency } from '@/utils/currency'

/**
 * A4 — Pencarian global lokal.
 *
 * Satu kolom mencari transaksi, tugas, jurnal, wishlist, anggota, dompet,
 * dan kategori dari Dexie (tanpa server). Hasil hanya dari data yang boleh
 * dilihat pengguna: baris miliknya, ditambah tugas workspace dan
 * transaksi/dompet bersama yang keanggotaannya sudah diterima.
 */

export type SearchGroupKind =
  | 'transaction'
  | 'task'
  | 'journal'
  | 'wishlist'
  | 'member'
  | 'wallet'
  | 'category'

export interface SearchResultItem {
  id: string
  kind: SearchGroupKind
  title: string
  subtitle: string
  href: string
}

export interface SearchGroup {
  kind: SearchGroupKind
  label: string
  items: SearchResultItem[]
}

export const SEARCH_MIN_LENGTH = 2
export const SEARCH_LIMIT_PER_GROUP = 5

const GROUP_LABELS: Record<SearchGroupKind, string> = {
  transaction: 'Transaksi',
  task: 'Tugas',
  journal: 'Jurnal',
  wishlist: 'Wishlist',
  member: 'Anggota',
  wallet: 'Dompet',
  category: 'Kategori',
}

function matches(query: string, ...fields: Array<string | null | undefined>): boolean {
  return fields.some(f => f?.toLowerCase().includes(query))
}

async function acceptedIds(
  table: 'workspace_members' | 'wallet_members',
  key: 'workspace_id' | 'wallet_id',
  userId: string,
): Promise<Set<string>> {
  const rows = await db.table(table).where('user_id').equals(userId).toArray()
  return new Set(
    rows
      .filter((r: { status?: string }) => r.status === 'accepted')
      .map((r: Record<string, string>) => r[key]),
  )
}

export async function searchGlobal(
  userId: string,
  rawQuery: string,
  limit = SEARCH_LIMIT_PER_GROUP,
): Promise<SearchGroup[]> {
  const query = rawQuery.trim().toLowerCase()
  if (!userId || query.length < SEARCH_MIN_LENGTH) return []

  const [workspaceIds, walletIds] = await Promise.all([
    acceptedIds('workspace_members', 'workspace_id', userId),
    acceptedIds('wallet_members', 'wallet_id', userId),
  ])

  const own = <T extends { user_id: string }>(rows: T[]) =>
    rows.filter(r => r.user_id === userId)

  const [transactions, tasks, journals, wishlists, members, wallets, categories] =
    await Promise.all([
      db.transactions.toArray(),
      db.tasks.toArray(),
      db.journal_entries.where('user_id').equals(userId).toArray(),
      db.wishlists.where('user_id').equals(userId).toArray(),
      db.members.where('user_id').equals(userId).toArray(),
      db.wallets.toArray(),
      db.categories.where('user_id').equals(userId).toArray(),
    ])

  const groups: SearchGroup[] = []
  const push = (kind: SearchGroupKind, items: SearchResultItem[]) => {
    if (items.length > 0) {
      groups.push({ kind, label: GROUP_LABELS[kind], items: items.slice(0, limit) })
    }
  }

  push(
    'transaction',
    transactions
      .filter(
        t =>
          !t.deleted_at &&
          (t.user_id === userId || walletIds.has(t.wallet_id)) &&
          matches(query, t.note),
      )
      .map(t => ({
        id: t.id,
        kind: 'transaction' as const,
        title: t.note?.trim() || 'Transaksi',
        subtitle: `${t.type === 'income' ? '+' : '-'}${formatCurrency(t.amount)} · ${t.transaction_date}`,
        href: '/app/finance?tab=transaksi',
      })),
  )

  push(
    'task',
    tasks
      .filter(
        t =>
          !t.deleted_at &&
          (t.user_id === userId ||
            t.assignee_id === userId ||
            (t.workspace_id != null && workspaceIds.has(t.workspace_id))) &&
          matches(query, t.title, t.description, t.category),
      )
      .map(t => ({
        id: t.id,
        kind: 'task' as const,
        title: t.title,
        subtitle: t.due_date ? `Jatuh tempo ${t.due_date.slice(0, 10)}` : 'Tanpa tenggat',
        href: '/app/todo',
      })),
  )

  push(
    'journal',
    own(journals)
      .filter(j => matches(query, j.title, j.content))
      .map(j => ({
        id: j.id,
        kind: 'journal' as const,
        title: j.title,
        subtitle: j.entry_date,
        href: '/app/todo',
      })),
  )

  push(
    'wishlist',
    own(wishlists)
      .filter(w => matches(query, w.title, w.note))
      .map(w => ({
        id: w.id,
        kind: 'wishlist' as const,
        title: w.title,
        subtitle: formatCurrency(w.estimated_price),
        href: '/app/todo',
      })),
  )

  push(
    'member',
    own(members)
      .filter(m => matches(query, m.name, m.note))
      .map(m => ({
        id: m.id,
        kind: 'member' as const,
        title: m.name,
        subtitle: m.is_active ? 'Anggota aktif' : 'Anggota nonaktif',
        href: '/app/attendance',
      })),
  )

  push(
    'wallet',
    wallets
      .filter(
        w =>
          (w.user_id === userId || walletIds.has(w.id)) &&
          matches(query, w.name, w.note),
      )
      .map(w => ({
        id: w.id,
        kind: 'wallet' as const,
        title: w.name,
        subtitle: 'Dompet',
        href: '/app/finance?tab=dompet',
      })),
  )

  push(
    'category',
    own(categories)
      .filter(c => matches(query, c.name))
      .map(c => ({
        id: c.id,
        kind: 'category' as const,
        title: c.name,
        subtitle: c.type === 'income' ? 'Kategori pemasukan' : 'Kategori pengeluaran',
        href: '/app/finance?tab=kategori',
      })),
  )

  return groups
}
