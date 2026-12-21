import Dexie from 'dexie'
import { db } from '@/lib/db'
import type { SyncOperationType } from '@/types'
import { sanitizeSyncPayload } from './payloadColumns'
import { isDemoUserId } from '@/lib/demoUser'

// ─── Sync Queue Helper ────────────────────────────────────────────────────────
// Repositories call this inside the same Dexie transaction as the local
// write (#23), so a crash can never leave a local change without its sync
// entry, or a sync entry without the local change.

export interface SyncQueueData {
  user_id: string
  operation: SyncOperationType
  entity: string
  entity_id: string
  payload: Record<string, unknown> | null
}

function triggerSync(userId: string): void {
  if (typeof navigator === 'undefined' || !navigator.onLine) return
  import('@/lib/sync/syncEngine').then(({ processSyncQueue }) => {
    processSyncQueue(userId).catch(() => {})
  })
}

export async function addToSyncQueue(data: SyncQueueData): Promise<string> {
  const id = crypto.randomUUID()

  // Mode demo: data contoh hanya tersimpan di perangkat ini (janji banner
  // demo), jadi perubahan demo tidak pernah masuk antrean cloud dan tidak
  // memicu sinkronisasi. Tanpa ini setiap aksi demo gagal sinkron karena
  // tidak ada sesi Supabase untuk pengguna demo.
  if (isDemoUserId(data.user_id)) return id
  const timestamp = new Date().toISOString()

  // #22 coalescing: a delete supersedes any still-pending create/update for
  // the same entity, so a stale upsert can never resurrect deleted data.
  // A create after a pending delete (same id re-created) cancels the delete.
  const pendingForEntity = await db.sync_queue
    .where('entity_id')
    .equals(data.entity_id)
    .and(
      item =>
        item.user_id === data.user_id &&
        item.entity === data.entity &&
        (item.status === 'pending' || item.status === 'failed')
    )
    .toArray()

  if (data.operation === 'delete') {
    const superseded = pendingForEntity.filter(item => item.operation !== 'delete')
    if (superseded.length > 0) {
      await db.sync_queue.bulkDelete(superseded.map(item => item.id))
    }
    // If the row was created offline and never synced, the delete is moot:
    // nothing exists on the server, so no queue entry is needed at all.
    const hadUnsyncedCreate = superseded.some(
      item => item.operation === 'create' && item.status === 'pending' && item.retry_count === 0
    )
    const hadSyncedHistory = pendingForEntity.some(item => item.operation === 'delete')
    if (hadUnsyncedCreate && !hadSyncedHistory) {
      return id
    }
  } else {
    const pendingDeletes = pendingForEntity.filter(item => item.operation === 'delete')
    if (pendingDeletes.length > 0) {
      await db.sync_queue.bulkDelete(pendingDeletes.map(item => item.id))
    }
    // An update supersedes earlier pending updates for the same entity:
    // only the newest payload matters, and ordering stays unambiguous.
    if (data.operation === 'update') {
      const staleUpdates = pendingForEntity.filter(item => item.operation === 'update')
      if (staleUpdates.length > 0) {
        await db.sync_queue.bulkDelete(staleUpdates.map(item => item.id))
      }
    }
  }

  await db.sync_queue.add({
    id,
    user_id: data.user_id,
    operation: data.operation,
    entity: data.entity,
    entity_id: data.entity_id,
    // #20: never let a local-only field reach PostgREST.
    payload: sanitizeSyncPayload(data.entity, data.payload),
    status: 'pending',
    retry_count: 0,
    last_error: null,
    created_at: timestamp,
    updated_at: timestamp,
  })

  // Trigger immediate push to Supabase Cloud if online. When called inside
  // a Dexie transaction (#23), wait for commit so the queue row is visible.
  const currentTx = Dexie.currentTransaction
  if (currentTx) {
    currentTx.on('complete', () => triggerSync(data.user_id))
  } else {
    triggerSync(data.user_id)
  }

  return id
}

// ─── Entity Helpers ───────────────────────────────────────────────────────────
// Map entity names to their Supabase table names

export const ENTITY_NAMES = {
  member: 'member',
  attendance: 'attendance',
  wallet: 'wallet',
  category: 'category',
  transaction: 'transaction',
  recurring_transaction: 'recurring_transaction',
  budget: 'budget',
  savings_goal: 'savings_goal',
  debt: 'debt',
  task: 'task',
  subtask: 'subtask',
  habit: 'habit',
  habit_log: 'habit_log',
  wallet_member: 'wallet_member',
  workspace: 'workspace',
  workspace_member: 'workspace_member',
  wishlist: 'wishlist',
  journal_entry: 'journal_entry',
} as const

// ─── Convenience Functions ────────────────────────────────────────────────────

export function queueCreate(
  userId: string,
  entity: string,
  entityId: string,
  payload: Record<string, unknown>
): Promise<string> {
  return addToSyncQueue({
    user_id: userId,
    operation: 'create',
    entity,
    entity_id: entityId,
    payload,
  })
}

export function queueUpdate(
  userId: string,
  entity: string,
  entityId: string,
  payload: Record<string, unknown>
): Promise<string> {
  return addToSyncQueue({
    user_id: userId,
    operation: 'update',
    entity,
    entity_id: entityId,
    payload,
  })
}

export function queueDelete(userId: string, entity: string, entityId: string): Promise<string> {
  return addToSyncQueue({
    user_id: userId,
    operation: 'delete',
    entity,
    entity_id: entityId,
    payload: null,
  })
}
