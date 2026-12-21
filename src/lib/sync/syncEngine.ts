import { supabase } from '@/lib/supabase'
import { sanitizeSyncPayload } from './payloadColumns'
import { isDemoUserId } from '@/lib/demoUser'
import type { Database } from '@/types'

// ─── Entity to Supabase table mapping ─────────────────────────────────────────

const ENTITY_TABLE_MAP: Record<string, keyof Database['public']['Tables']> = {
  member: 'members',
  attendance: 'attendance',
  wallet: 'wallets',
  wallet_member: 'wallet_members',
  workspace: 'workspaces',
  workspace_member: 'workspace_members',
  category: 'categories',
  transaction: 'transactions',
  budget: 'budgets',
  savings_goal: 'savings_goals',
  debt: 'debts',
  task: 'tasks',
  subtask: 'subtasks',
  recurring_transaction: 'recurring_transactions',
  habit: 'habits',
  habit_log: 'habit_logs',
  wishlist: 'wishlists',
  journal_entry: 'journal_entries',
}

// ─── Dependency ordering ──────────────────────────────────────────────────────
// Parent entities must sync before children

const DEPENDENCY_ORDER = [
  'workspace',
  'workspace_member',
  'member',
  'wallet',
  'wallet_member',
  'category',
  'task',
  'attendance',
  'transaction',
  'recurring_transaction',
  'budget',
  'savings_goal',
  'debt',
  'subtask',
  'habit',
  'habit_log',
  'wishlist',
  'journal_entry',
]

// ─── Sync Queue Item Type ─────────────────────────────────────────────────────

interface SyncQueueItem {
  id: string
  user_id: string
  operation: 'create' | 'update' | 'delete'
  entity: string
  entity_id: string
  payload: Record<string, unknown> | null
  status: 'pending' | 'processing' | 'failed' | 'completed'
  retry_count: number
  last_error: string | null
  created_at: string
  updated_at: string
}

// ─── Concurrency Guard ────────────────────────────────────────────────────────

let isSyncing = false

export function isSyncInProgress(): boolean {
  return isSyncing
}

/**
 * Whether a pulled server row may overwrite the local row.
 *
 * Every pulled table has updated_at, so a server row without a usable
 * updated_at is incomplete: it must never overwrite an existing local
 * row, which may hold a newer edit whose queue entry already cleared.
 * (Rows with unsynced queue entries are skipped before this check.)
 * A server row wins only when it is provably newer than the local row;
 * a local row without updated_at has no claim to being newer.
 */
export function shouldApplyRemoteRow(
  local: { updated_at?: unknown } | undefined | null,
  remote: { updated_at?: unknown }
): boolean {
  if (!local) return true
  const remoteTime =
    typeof remote.updated_at === 'string' ? new Date(remote.updated_at).getTime() : NaN
  if (Number.isNaN(remoteTime)) return false
  const localTime =
    typeof local.updated_at === 'string' ? new Date(local.updated_at).getTime() : NaN
  if (Number.isNaN(localTime)) return true
  return remoteTime > localTime
}

// ─── Exponential Backoff ──────────────────────────────────────────────────────

const MAX_RETRY_COUNT = 5
const BASE_DELAY_MS = 1000

export function calculateBackoffDelay(retryCount: number): number {
  return BASE_DELAY_MS * Math.pow(2, retryCount)
}

// ─── Conflict Resolution ──────────────────────────────────────────────────────

export function resolveConflict(localUpdated: string, remoteUpdated: string): 'local' | 'remote' {
  const localTime = new Date(localUpdated).getTime()
  const remoteTime = new Date(remoteUpdated).getTime()

  if (localTime >= remoteTime) {
    return 'local'
  }
  return 'remote'
}

// ─── Dependency Sorting ───────────────────────────────────────────────────────

export function sortByDependency(items: SyncQueueItem[]): SyncQueueItem[] {
  return [...items].sort((a, b) => {
    const aIndex = DEPENDENCY_ORDER.indexOf(a.entity)
    const bIndex = DEPENDENCY_ORDER.indexOf(b.entity)
    // Entities not in the list get a high index (processed last)
    const aPriority = aIndex === -1 ? DEPENDENCY_ORDER.length : aIndex
    const bPriority = bIndex === -1 ? DEPENDENCY_ORDER.length : bIndex
    if (aPriority !== bPriority) return aPriority - bPriority
    // Same dependency level: strictly chronological, so an older create or
    // update can never land after a newer delete for the same entity (#22).
    return a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0
  })
}

// ─── Queue Read Operations ────────────────────────────────────────────────────

export async function listPendingItems(userId: string): Promise<SyncQueueItem[]> {
  const { db } = await import('@/lib/db')
  const items = await db.sync_queue
    .where('status')
    .equals('pending')
    .and(item => item.user_id === userId)
    .toArray()
  return sortByDependency(items)
}

export async function listProcessingItems(userId: string): Promise<SyncQueueItem[]> {
  const { db } = await import('@/lib/db')
  const items = await db.sync_queue
    .where('status')
    .equals('processing')
    .and(item => item.user_id === userId)
    .toArray()
  return sortByDependency(items)
}

export async function listFailedItems(userId: string): Promise<SyncQueueItem[]> {
  const { db } = await import('@/lib/db')
  return db.sync_queue
    .where('status')
    .equals('failed')
    .and(item => item.user_id === userId)
    .toArray()
}

export async function getPendingCount(userId: string): Promise<number> {
  const { db } = await import('@/lib/db')
  return db.sync_queue
    .where('status')
    .equals('pending')
    .and(item => item.user_id === userId)
    .count()
}

export async function getFailedCount(userId: string): Promise<number> {
  const { db } = await import('@/lib/db')
  return db.sync_queue
    .where('status')
    .equals('failed')
    .and(item => item.user_id === userId)
    .count()
}

// ─── Queue Update Operations ──────────────────────────────────────────────────

async function markProcessing(id: string): Promise<void> {
  const { db } = await import('@/lib/db')
  await db.sync_queue.update(id, {
    status: 'processing',
    updated_at: new Date().toISOString(),
  })
}

async function markCompleted(id: string): Promise<void> {
  const { db } = await import('@/lib/db')
  await db.sync_queue.update(id, {
    status: 'completed',
    updated_at: new Date().toISOString(),
  })
}

async function markFailed(id: string, error: string): Promise<void> {
  const { db } = await import('@/lib/db')
  const item = await db.sync_queue.get(id)
  await db.sync_queue.update(id, {
    status: 'failed',
    last_error: error,
    retry_count: (item?.retry_count ?? 0) + 1,
    updated_at: new Date().toISOString(),
  })
}

async function markPending(id: string): Promise<void> {
  const { db } = await import('@/lib/db')
  await db.sync_queue.update(id, {
    status: 'pending',
    updated_at: new Date().toISOString(),
  })
}

// ─── Recovery: Reset stuck processing items ───────────────────────────────────

export async function recoverStuckItems(userId: string): Promise<number> {
  const items = await listProcessingItems(userId)
  for (const item of items) {
    await markPending(item.id)
  }
  return items.length
}

// ─── Supabase Operations ──────────────────────────────────────────────────────

type SupabaseTable = keyof Database['public']['Tables']

interface SupabaseResult {
  error: string | null
  /** Postgres SQLSTATE from PostgREST, e.g. '23505' for unique_violation. */
  code?: string
}

async function upsertToSupabase(
  table: SupabaseTable,
  data: Record<string, unknown>
): Promise<SupabaseResult> {
  const { error } = await supabase.from(table).upsert(data as never, { onConflict: 'id' })

  if (error) {
    return { error: error.message, code: error.code }
  }
  return { error: null }
}

async function deleteFromSupabase(
  table: SupabaseTable,
  entityId: string
): Promise<SupabaseResult> {
  const { error } = await supabase.from(table).delete().eq('id', entityId)

  if (error) {
    return { error: error.message, code: error.code }
  }
  return { error: null }
}

// ─── Unique-violation conflict resolution (#28) ───────────────────────────────
// An upsert keyed on `id` can still hit 23505 on a natural-key unique
// index when the same logical row was created twice with different ids:
// duplicate default categories (user_id + lower(name) + type, index
// prepared in Phase 1, created after the manual dedup), a habit log for
// the same day on two devices, a repeated attendance/budget/member row.
// Retrying the identical payload can never succeed, so the queue item
// must not sit failed forever. Resolution, in order:
//   1. A row with the same natural key exists under a different id:
//      merge the local fields onto that row (last-writer-wins, matching
//      resolveConflict), adopt it locally, drop the local duplicate and
//      repoint local references (category_id) to the surviving id.
//   2. A row with our id already exists: the data is on the server,
//      mark the item completed.
//   3. Neither: leave the item failed/retryable (bounded by
//      MAX_RETRY_COUNT) with the original error.

interface NaturalKeyFilter {
  column: string
  value: unknown
  /** Case-insensitive exact match (for the lower(name) category index). */
  ilike?: boolean
}

function escapeIlike(value: string): string {
  return value.replace(/[\\%_]/g, ch => `\\${ch}`)
}

const NATURAL_KEY_FILTERS: Record<
  string,
  (payload: Record<string, unknown>) => NaturalKeyFilter[] | null
> = {
  category: p =>
    p.user_id && p.name && p.type
      ? [
          { column: 'user_id', value: p.user_id },
          { column: 'name', value: escapeIlike(String(p.name)), ilike: true },
          { column: 'type', value: p.type },
        ]
      : null,
  habit_log: p =>
    p.user_id && p.habit_id && p.completed_date
      ? [
          { column: 'user_id', value: p.user_id },
          { column: 'habit_id', value: p.habit_id },
          { column: 'completed_date', value: p.completed_date },
        ]
      : null,
  attendance: p =>
    p.user_id && p.member_id && p.attendance_date
      ? [
          { column: 'user_id', value: p.user_id },
          { column: 'member_id', value: p.member_id },
          { column: 'attendance_date', value: p.attendance_date },
        ]
      : null,
  budget: p =>
    p.user_id && p.category_id && p.month != null && p.year != null
      ? [
          { column: 'user_id', value: p.user_id },
          { column: 'category_id', value: p.category_id },
          { column: 'month', value: p.month },
          { column: 'year', value: p.year },
        ]
      : null,
  transaction: p =>
    p.user_id && p.recurring_occurrence_key
      ? [
          { column: 'user_id', value: p.user_id },
          { column: 'recurring_occurrence_key', value: p.recurring_occurrence_key },
        ]
      : null,
  workspace_member: p =>
    p.workspace_id && p.user_id
      ? [
          { column: 'workspace_id', value: p.workspace_id },
          { column: 'user_id', value: p.user_id },
        ]
      : null,
  wallet_member: p =>
    p.wallet_id && p.user_id
      ? [
          { column: 'wallet_id', value: p.wallet_id },
          { column: 'user_id', value: p.user_id },
        ]
      : null,
}

async function fetchRemoteRows(
  table: SupabaseTable,
  filters: NaturalKeyFilter[]
): Promise<Record<string, unknown>[] | null> {
  let query = (supabase.from(table) as any).select('*')
  for (const filter of filters) {
    query = filter.ilike
      ? query.ilike(filter.column, filter.value)
      : query.eq(filter.column, filter.value)
  }
  const { data, error } = await query
  if (error || !Array.isArray(data)) return null
  return data as Record<string, unknown>[]
}

/** Adopt the surviving remote row locally and drop the local duplicate. */
async function adoptRemoteRow(
  entity: string,
  table: SupabaseTable,
  duplicateId: string,
  survivor: Record<string, unknown>
): Promise<void> {
  const { db } = await import('@/lib/db')
  const survivorId = String(survivor.id)
  const dexieTable = (db as any)[table]
  if (!dexieTable) return

  const tables: any[] = [dexieTable, db.sync_queue]
  if (entity === 'category') {
    tables.push(db.transactions, db.budgets, db.recurring_transactions)
  }

  await db.transaction('rw', tables, async () => {
    await dexieTable.put(survivor)
    if (duplicateId !== survivorId) {
      await dexieTable.delete(duplicateId)
    }
    if (entity === 'category' && duplicateId !== survivorId) {
      // Repoint local references so nothing dangles at the dropped id,
      // including still-queued payloads that carry the duplicate id.
      for (const refTable of [db.transactions, db.budgets, db.recurring_transactions]) {
        // filter(), not where(): category_id is not a Dexie index on
        // recurring_transactions.
        const refs = await refTable.filter(ref => ref.category_id === duplicateId).toArray()
        for (const ref of refs) {
          await refTable.update(ref.id, { category_id: survivorId })
        }
      }
      const queued = await db.sync_queue
        .filter(
          item =>
            (item.status === 'pending' || item.status === 'failed') &&
            item.payload?.category_id === duplicateId
        )
        .toArray()
      for (const item of queued) {
        await db.sync_queue.update(item.id, {
          payload: { ...item.payload, category_id: survivorId },
        })
      }
    }
  })
}

/**
 * Try to resolve a 23505 for a create/update item. Returns true when the
 * item can be marked completed, false when it should stay failed.
 */
export async function resolveUniqueViolation(
  item: SyncQueueItem,
  table: SupabaseTable,
  payload: Record<string, unknown>
): Promise<boolean> {
  const payloadId = typeof payload.id === 'string' ? payload.id : item.entity_id

  const naturalKey = NATURAL_KEY_FILTERS[item.entity]?.(payload) ?? null
  if (naturalKey) {
    const matches = await fetchRemoteRows(table, naturalKey)
    const survivor = matches?.find(row => row.id !== payloadId) ?? matches?.[0]
    if (survivor) {
      if (survivor.id === payloadId) return true
      // Merge local fields onto the surviving row, then adopt it.
      const merged = { ...payload, id: survivor.id }
      const { error } = await upsertToSupabase(table, merged)
      if (error) return false
      await adoptRemoteRow(item.entity, table, payloadId, { ...survivor, ...merged })
      return true
    }
  }

  const byId = await fetchRemoteRows(table, [{ column: 'id', value: payloadId }])
  return Boolean(byId && byId.length > 0)
}

// ─── Single Item Sync ─────────────────────────────────────────────────────────

export async function syncItem(item: SyncQueueItem): Promise<boolean> {
  const tableName = ENTITY_TABLE_MAP[item.entity]
  if (!tableName) {
    await markFailed(item.id, `Entity tidak dikenal: ${item.entity}`)
    return false
  }

  await markProcessing(item.id)

  try {
    let result: SupabaseResult
    let cleanPayload: Record<string, unknown> | null = null

    switch (item.operation) {
      case 'create':
      case 'update':
        if (!item.payload) {
          await markFailed(item.id, 'Payload kosong untuk operasi create/update')
          return false
        }
        cleanPayload = sanitizeSyncPayload(item.entity, item.payload) ?? {}
        result = await upsertToSupabase(tableName, cleanPayload)
        break
      case 'delete':
        result = await deleteFromSupabase(tableName, item.entity_id)
        break
      default:
        await markFailed(item.id, `Operasi tidak dikenal: ${item.operation}`)
        return false
    }

    if (result.error) {
      // #28: a unique violation will never succeed on blind retry;
      // resolve it against the existing row instead of poisoning the queue.
      if (result.code === '23505' && cleanPayload) {
        const resolved = await resolveUniqueViolation(item, tableName, cleanPayload).catch(
          () => false
        )
        if (resolved) {
          await markCompleted(item.id)
          return true
        }
      }
      const retryCount = (item.retry_count ?? 0) + 1
      if (retryCount >= MAX_RETRY_COUNT) {
        await markFailed(item.id, `Max retry tercapai: ${result.error}`)
      } else {
        await markFailed(item.id, result.error)
      }
      return false
    }

    await markCompleted(item.id)
    return true
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error'
    await markFailed(item.id, `Sync error: ${errorMessage}`)
    return false
  }
}

// ─── Full Sync Process ────────────────────────────────────────────────────────

export interface SyncResult {
  processed: number
  succeeded: number
  failed: number
  errors: string[]
}

async function executeSyncQueue(userId: string): Promise<SyncResult> {
  const result: SyncResult = { processed: 0, succeeded: 0, failed: 0, errors: [] }

  try {
    // Recovery: reset any stuck processing items
    await recoverStuckItems(userId)

    // #27 automatic retry: failed items whose backoff has elapsed go back
    // to pending without waiting for a manual retry tap.
    await requeueEligibleFailedItems(userId)

    // Get pending items (already sorted by dependency)
    const items = await listPendingItems(userId)

    for (const item of items) {
      // Re-check status in case it changed during processing
      const { db } = await import('@/lib/db')
      const current = await db.sync_queue.get(item.id)
      if (!current || current.status !== 'pending') {
        continue
      }

      const success = await syncItem(item)
      result.processed++
      if (success) {
        result.succeeded++
      } else {
        result.failed++
        const updated = await db.sync_queue.get(item.id)
        if (updated?.last_error) {
          result.errors.push(updated.last_error)
        }
      }
    }

    // Cleanup old completed items after successful sync
    if (result.succeeded > 0) {
      await cleanupOldCompletedItems(userId)
    }

    // #27 schedule the next automatic retry for anything still failed.
    scheduleRetryTimer(userId)
  } finally {
    // The isSyncing guard is owned and released by processSyncQueue.
  }

  return result
}

export async function processSyncQueue(userId: string): Promise<SyncResult> {
  // In-memory concurrency guard, claimed synchronously before the first
  // await. Setting it only inside executeSyncQueue left a window while
  // awaiting navigator.locks.request (or its error fallback) in which a
  // second call also passed the check and both processed the queue.
  if (isSyncing) {
    return { processed: 0, succeeded: 0, failed: 0, errors: [] }
  }
  isSyncing = true

  try {
    // Mode demo tidak pernah menyinkronkan ke cloud. Entri antrean demo lama
    // (dari sebelum penjaga ini ada) dibuang agar indikator tidak lagi
    // menampilkan gagal sinkron untuk data yang memang hanya lokal.
    if (isDemoUserId(userId)) {
      const { db } = await import('@/lib/db')
      await db.sync_queue.where('user_id').equals(userId).delete()
      return { processed: 0, succeeded: 0, failed: 0, errors: [] }
    }

    // Cross-tab mutex guard via Web Locks API when available in browser
    if (typeof navigator !== 'undefined' && 'locks' in navigator) {
      try {
        return await navigator.locks.request(
          `worksphere_sync_${userId}`,
          { ifAvailable: true },
          async lock => {
            if (!lock) {
              // Another tab is currently processing the sync queue
              return { processed: 0, succeeded: 0, failed: 0, errors: [] }
            }
            return await executeSyncQueue(userId)
          }
        )
      } catch {
        return await executeSyncQueue(userId)
      }
    }

    return await executeSyncQueue(userId)
  } finally {
    isSyncing = false
  }
}

// ─── Automatic Retry (#27) ────────────────────────────────────────────────────

export function isRetryEligible(
  item: Pick<SyncQueueItem, 'status' | 'retry_count' | 'updated_at'>,
  nowMs: number = Date.now()
): boolean {
  if (item.status !== 'failed') return false
  if (item.retry_count >= MAX_RETRY_COUNT) return false
  const elapsed = nowMs - new Date(item.updated_at).getTime()
  return elapsed >= calculateBackoffDelay(item.retry_count)
}

export async function requeueEligibleFailedItems(userId: string): Promise<number> {
  const { db } = await import('@/lib/db')
  const failed = await listFailedItems(userId)
  let requeued = 0
  for (const item of failed) {
    if (isRetryEligible(item)) {
      await db.sync_queue.update(item.id, {
        status: 'pending',
        updated_at: new Date().toISOString(),
      })
      requeued++
    }
  }
  return requeued
}

let retryTimer: ReturnType<typeof setTimeout> | null = null

function scheduleRetryTimer(userId: string): void {
  if (typeof setTimeout === 'undefined') return
  if (retryTimer) clearTimeout(retryTimer)
  // Poll again after the shortest backoff; eligibility is re-checked then.
  retryTimer = setTimeout(() => {
    retryTimer = null
    if (typeof navigator !== 'undefined' && !navigator.onLine) return
    processSyncQueue(userId).catch(() => {})
  }, calculateBackoffDelay(1))
}

// ─── Retry Failed Items ───────────────────────────────────────────────────────

export async function retryFailedItems(userId: string): Promise<SyncResult> {
  const { db } = await import('@/lib/db')
  const items = await listFailedItems(userId)

  // Reset failed items to pending
  for (const item of items) {
    await db.sync_queue.update(item.id, {
      status: 'pending',
      updated_at: new Date().toISOString(),
    })
  }

  return processSyncQueue(userId)
}

// ─── Cleanup Completed Items ──────────────────────────────────────────────────

const DEFAULT_RETENTION_MS = 24 * 60 * 60 * 1000 // 24 hours

export async function cleanupOldCompletedItems(
  userId: string,
  retentionMs: number = DEFAULT_RETENTION_MS
): Promise<number> {
  const { db } = await import('@/lib/db')
  const cutoff = new Date(Date.now() - retentionMs).toISOString()

  const items = await db.sync_queue
    .where('status')
    .equals('completed')
    .and(item => item.user_id === userId && item.updated_at < cutoff)
    .toArray()

  if (items.length === 0) return 0

  const ids = items.map(item => item.id)
  await db.sync_queue.bulkDelete(ids)
  return ids.length
}

export async function cleanupCompletedItems(userId: string): Promise<number> {
  const { db } = await import('@/lib/db')
  return db.sync_queue
    .where('status')
    .equals('completed')
    .and(item => item.user_id === userId)
    .delete()
}

// ─── Cloud Pull & Realtime Multi-Device Sync ─────────────────────────────────

/**
 * Pull all cloud data for a user into local Dexie (Downsync).
 *
 * Besides rows the user owns, this pulls shared data RLS already allows:
 * pending invitations addressed to the user's email plus the parent
 * workspace/wallet of each pending invitation (so the banner can show
 * its name), workspaces/wallets where the user is an accepted member,
 * fellow members of those, tasks
 * in those workspaces (or assigned to the user), and transactions in
 * shared wallets. Delete reconciliation only removes a local row when
 * the fetch covering its scope succeeded and the row has no unsynced
 * queue entry; a failed pull never deletes anything.
 */
export async function pullCloudData(userId: string, userEmail?: string | null): Promise<void> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return
  if (!userId) return
  // Mode demo: tidak ada data cloud untuk ditarik.
  if (isDemoUserId(userId)) return

  const { db } = await import('@/lib/db')
  const PAGE_SIZE = 1000
  let hasUpdates = false

  let email = userEmail?.trim().toLowerCase() || null
  if (!email) {
    try {
      const { data } = await supabase.auth.getUser()
      email = data.user?.email?.trim().toLowerCase() || null
    } catch {
      email = null
    }
  }

  // Entities with unsynced local changes must never be deleted or
  // overwritten by a pull.
  const queued = await db.sync_queue
    .where('user_id')
    .equals(userId)
    .and(item => item.status === 'pending' || item.status === 'failed' || item.status === 'processing')
    .toArray()
  const queuedEntityIds = new Set(queued.map(item => item.entity_id))

  type Row = Record<string, any>
  type Filter = (query: any) => any

  /** Paginated fetch; null means the fetch failed (never delete then). */
  async function fetchAll(table: string, filter: Filter): Promise<Row[] | null> {
    const rows: Row[] = []
    try {
      for (let from = 0; ; from += PAGE_SIZE) {
        const { data, error } = await filter((supabase.from(table) as any).select('*'))
          .order('id', { ascending: true })
          .range(from, from + PAGE_SIZE - 1)
        if (error || !Array.isArray(data)) return null
        rows.push(...data)
        if (data.length < PAGE_SIZE) break
      }
    } catch {
      return null
    }
    return rows
  }

  /** Fetch by id-list filters, chunked; null if any chunk failed. */
  async function fetchByIds(
    table: string,
    column: string,
    ids: string[]
  ): Promise<Row[] | null> {
    if (ids.length === 0) return []
    const rows: Row[] = []
    for (let i = 0; i < ids.length; i += 100) {
      const chunk = await fetchAll(table, q => q.in(column, ids.slice(i, i + 100)))
      if (chunk === null) return null
      rows.push(...chunk)
    }
    return rows
  }

  function dedupe(rows: Row[]): Row[] {
    return [...new Map(rows.map(r => [r.id, r])).values()]
  }

  async function upsertRows(dexieKey: string, rows: Row[]): Promise<void> {
    for (const item of rows) {
      if (queuedEntityIds.has(item.id)) continue
      const local = await (db as any)[dexieKey].get(item.id)
      if (shouldApplyRemoteRow(local, item)) {
        await (db as any)[dexieKey].put(item)
        hasUpdates = true
      }
    }
  }

  // ── Memberships first: they define the shared scope ──────────────────
  async function fetchMemberships(table: string): Promise<Row[] | null> {
    const mine = await fetchAll(table, q => q.eq('user_id', userId))
    if (mine === null) return null
    if (!email) return mine
    const invited = await fetchAll(table, q => q.ilike('invited_email', escapeIlike(email)))
    if (invited === null) return null
    return dedupe([...mine, ...invited])
  }

  const workspaceMemberships = await fetchMemberships('workspace_members')
  const walletMemberships = await fetchMemberships('wallet_members')
  const membershipsKnown = workspaceMemberships !== null && walletMemberships !== null

  const acceptedWorkspaceIds = (workspaceMemberships ?? [])
    .filter(m => m.status === 'accepted')
    .map(m => m.workspace_id as string)
  const acceptedWalletIds = (walletMemberships ?? [])
    .filter(m => m.status === 'accepted')
    .map(m => m.wallet_id as string)
  // Parents of pending invitations: readable via the pending-invitee
  // SELECT policies, pulled only so the invitation shows its name.
  // Lists/balances filter own/accepted, so these never act as joined.
  const pendingWorkspaceIds = (workspaceMemberships ?? [])
    .filter(m => m.status === 'pending')
    .map(m => m.workspace_id as string)
  const pendingWalletIds = (walletMemberships ?? [])
    .filter(m => m.status === 'pending')
    .map(m => m.wallet_id as string)

  // Owned parents, needed to pull fellow members of own workspace/wallet.
  const ownedWorkspaces = await fetchAll('workspaces', q => q.eq('owner_id', userId))
  const ownedWallets = await fetchAll('wallets', q => q.eq('user_id', userId))
  const ownedWorkspaceIds = (ownedWorkspaces ?? []).map(w => w.id as string)
  const ownedWalletIds = (ownedWallets ?? []).map(w => w.id as string)

  const memberWorkspaceIds = [...new Set([...ownedWorkspaceIds, ...acceptedWorkspaceIds])]
  const memberWalletIds = [...new Set([...ownedWalletIds, ...acceptedWalletIds])]

  // ── Table pulls ───────────────────────────────────────────────────────
  // sharedScope: whether a local non-owned row falls in the fetched
  // shared scope, so absence remotely means it was deleted/revoked.
  interface TablePull {
    table: string
    dexieKey: string
    ownerColumn: string
    shared?: () => Promise<Row[] | null>
    inSharedScope?: (local: Row) => boolean
  }

  const tablesToSync: TablePull[] = [
    {
      table: 'workspaces', dexieKey: 'workspaces', ownerColumn: 'owner_id',
      shared: () => fetchByIds('workspaces', 'id', [...acceptedWorkspaceIds, ...pendingWorkspaceIds]),
      inSharedScope: () => membershipsKnown,
    },
    {
      table: 'workspace_members', dexieKey: 'workspace_members', ownerColumn: 'user_id',
      shared: async () => {
        if (!membershipsKnown) return null
        const fellows = await fetchByIds('workspace_members', 'workspace_id', memberWorkspaceIds)
        return fellows === null ? null : dedupe([...(workspaceMemberships ?? []), ...fellows])
      },
      inSharedScope: () => membershipsKnown,
    },
    { table: 'members', dexieKey: 'members', ownerColumn: 'user_id' },
    {
      table: 'wallets', dexieKey: 'wallets', ownerColumn: 'user_id',
      shared: () => fetchByIds('wallets', 'id', [...acceptedWalletIds, ...pendingWalletIds]),
      inSharedScope: () => membershipsKnown,
    },
    {
      table: 'wallet_members', dexieKey: 'wallet_members', ownerColumn: 'user_id',
      shared: async () => {
        if (!membershipsKnown) return null
        const fellows = await fetchByIds('wallet_members', 'wallet_id', memberWalletIds)
        return fellows === null ? null : dedupe([...(walletMemberships ?? []), ...fellows])
      },
      inSharedScope: () => membershipsKnown,
    },
    { table: 'categories', dexieKey: 'categories', ownerColumn: 'user_id' },
    {
      table: 'tasks', dexieKey: 'tasks', ownerColumn: 'user_id',
      shared: async () => {
        const inWorkspaces = await fetchByIds('tasks', 'workspace_id', acceptedWorkspaceIds)
        const assigned = await fetchAll('tasks', q => q.eq('assignee_id', userId))
        if (inWorkspaces === null || assigned === null) return null
        return dedupe([...inWorkspaces, ...assigned])
      },
      inSharedScope: local =>
        membershipsKnown &&
        (acceptedWorkspaceIds.includes(local.workspace_id) || local.assignee_id === userId),
    },
    { table: 'subtasks', dexieKey: 'subtasks', ownerColumn: 'user_id' },
    { table: 'habits', dexieKey: 'habits', ownerColumn: 'user_id' },
    { table: 'habit_logs', dexieKey: 'habit_logs', ownerColumn: 'user_id' },
    { table: 'attendance', dexieKey: 'attendance', ownerColumn: 'user_id' },
    {
      table: 'transactions', dexieKey: 'transactions', ownerColumn: 'user_id',
      shared: () => fetchByIds('transactions', 'wallet_id', acceptedWalletIds),
      inSharedScope: local =>
        membershipsKnown && acceptedWalletIds.includes(local.wallet_id),
    },
    { table: 'recurring_transactions', dexieKey: 'recurring_transactions', ownerColumn: 'user_id' },
    { table: 'budgets', dexieKey: 'budgets', ownerColumn: 'user_id' },
    { table: 'savings_goals', dexieKey: 'savings_goals', ownerColumn: 'user_id' },
    { table: 'debts', dexieKey: 'debts', ownerColumn: 'user_id' },
    { table: 'wishlists', dexieKey: 'wishlists', ownerColumn: 'user_id' },
    { table: 'journal_entries', dexieKey: 'journal_entries', ownerColumn: 'user_id' },
  ]

  for (const { table, dexieKey, ownerColumn, shared, inSharedScope } of tablesToSync) {
    try {
      const owned =
        table === 'workspaces'
          ? ownedWorkspaces
          : table === 'wallets'
            ? ownedWallets
            : await fetchAll(table, q => q.eq(ownerColumn, userId))
      // A failed pull must never trigger delete propagation.
      if (owned === null) continue

      const sharedRows = shared ? await shared() : []
      const remoteRows = dedupe([...owned, ...(sharedRows ?? [])])
      const remoteIds = new Set(remoteRows.map(r => r.id as string))
      await upsertRows(dexieKey, remoteRows)

      // Category dedup reconciliation: after the server-side dedup,
      // local duplicate categories (same user + lower(name) + type as a
      // surviving server row, different id) must disappear locally and
      // references repoint to the keeper. A duplicate whose create is
      // stuck failed in the queue (23505 against the unique index) is
      // resolved the same way, clearing its queue entries; a pending
      // or processing local category is never touched.
      if (table === 'categories') {
        const keyOf = (r: Row) =>
          `${r.user_id}:${String(r.name ?? '').trim().toLowerCase()}:${r.type}`
        const keeperByKey = new Map(remoteRows.map(r => [keyOf(r), r]))
        const localCats: Row[] = await db.categories.toArray().catch(() => [])
        for (const local of localCats) {
          if (local.user_id !== userId || remoteIds.has(local.id)) continue
          const keeper = keeperByKey.get(keyOf(local))
          if (!keeper || keeper.id === local.id) continue
          const queueItems = queued.filter(item => item.entity_id === local.id)
          if (queueItems.some(item => item.status !== 'failed')) continue
          await db.transaction(
            'rw',
            [db.categories, db.transactions, db.budgets, db.recurring_transactions, db.sync_queue],
            async () => {
              for (const refTable of [db.transactions, db.budgets, db.recurring_transactions]) {
                const refs = await refTable
                  .filter(ref => ref.category_id === local.id)
                  .toArray()
                for (const ref of refs) {
                  await refTable.update(ref.id, { category_id: keeper.id })
                }
              }
              const queuedRefs = await db.sync_queue
                .filter(
                  item =>
                    item.entity_id !== local.id &&
                    (item.status === 'pending' || item.status === 'failed') &&
                    item.payload?.category_id === local.id
                )
                .toArray()
              for (const item of queuedRefs) {
                await db.sync_queue.update(item.id, {
                  payload: { ...item.payload, category_id: keeper.id },
                })
              }
              for (const item of queueItems) {
                await db.sync_queue.delete(item.id)
              }
              await db.categories.delete(local.id)
            }
          )
          hasUpdates = true
        }
      }

      // Delete propagation: local rows absent remotely were deleted on
      // another device or membership was revoked. Only when every fetch
      // covering the row's scope succeeded, and never for queued rows.
      const localRows: Row[] = await (db as any)[dexieKey].toArray().catch(() => [])
      for (const local of localRows) {
        if (remoteIds.has(local.id) || queuedEntityIds.has(local.id)) continue
        const isOwned = local[ownerColumn] === userId
        const sharedCovered =
          sharedRows !== null && inSharedScope ? inSharedScope(local) : false
        // Non-owned rows in shared tables are only kept while a covering
        // membership exists; when memberships are known and the shared
        // fetch succeeded, absence means revoked/removed.
        const sharedTable = Boolean(shared)
        if (isOwned || sharedCovered || (sharedTable && membershipsKnown && sharedRows !== null)) {
          await (db as any)[dexieKey].delete(local.id)
          hasUpdates = true
        }
      }
    } catch {
      // Continue to next table
    }
  }

  // A1: refresh local in-app notifications from freshly pulled
  // invitations/tasks. Deterministic ids prevent duplicates.
  try {
    const { syncAppNotifications } = await import('@/lib/appNotifications')
    await syncAppNotifications(userId, email)
  } catch {
    // Notifications must never fail a pull.
  }

  if (hasUpdates && typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('worksphere-data-synced', { detail: { type: 'full-pull' } })
    )
  }
}

/**
 * Subscribe to realtime changes from other devices for this user
 */
export function subscribeToUserRealtime(userId: string): () => void {
  if (typeof window === 'undefined' || !userId) return () => {}
  // Mode demo: tidak ada perubahan cloud untuk diikuti.
  if (isDemoUserId(userId)) return () => {}

  const tables = [
    'workspaces',
    'workspace_members',
    'tasks',
    'subtasks',
    'habits',
    'habit_logs',
    'wallets',
    'wallet_members',
    'categories',
    'transactions',
    'recurring_transactions',
    'budgets',
    'savings_goals',
    'debts',
    'members',
    'attendance',
    'wishlists',
    'journal_entries',
  ]

  let channel = supabase.channel(`user-sync-all-${userId}`)

  for (const table of tables) {
    channel = channel.on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table,
      },
      async payload => {
        try {
          const record = (payload.new || payload.old) as any
          // Shared tables legitimately carry other users' rows (fellow
          // members, shared-wallet transactions, workspace tasks);
          // RLS already limits delivery to rows this user may see.
          const sharedTables = [
            'workspaces', 'workspace_members', 'wallets', 'wallet_members',
            'tasks', 'transactions',
          ]
          if (
            record &&
            record.user_id &&
            record.user_id !== userId &&
            !sharedTables.includes(table)
          ) {
            return
          }

          const { db } = await import('@/lib/db')
          const targetDexieKey = (table in db ? table : null) as keyof typeof db | null

          if (targetDexieKey && (db as any)[targetDexieKey]) {
            if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
              if (payload.new && (payload.new as any).id) {
                await (db as any)[targetDexieKey].put(payload.new)
              }
            } else if (payload.eventType === 'DELETE') {
              if (payload.old && (payload.old as any).id) {
                await (db as any)[targetDexieKey].delete((payload.old as any).id)
              }
            }

            window.dispatchEvent(
              new CustomEvent('worksphere-data-synced', {
                detail: { table, eventType: payload.eventType, record: payload.new || payload.old },
              })
            )
          }
        } catch (err) {
          console.warn('Realtime sync handler error:', err)
        }
      }
    )
  }

  channel.subscribe()

  return () => {
    supabase.removeChannel(channel)
  }
}

