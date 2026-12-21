import { db } from '@/lib/db'
import { dueDeadline } from '@/utils/date'
import type { AppNotification } from '@/types'

export const NOTIFICATIONS_CHANGED_EVENT = 'worksphere-notifications-changed'

function emitChanged() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(NOTIFICATIONS_CHANGED_EVENT))
  }
}

function isMine(
  row: { user_id: string | null; invited_email: string | null },
  userId: string,
  email: string | null
): boolean {
  if (row.user_id === userId) return true
  return Boolean(
    email && row.invited_email && row.invited_email.trim().toLowerCase() === email
  )
}

/**
 * Derive local in-app notifications from data already in Dexie:
 * pending workspace/wallet invitations addressed to the user and
 * incomplete tasks assigned to the user or due today/overdue.
 * Deterministic ids act as the watermark: repeated pulls never
 * duplicate a notification or resurrect a read one, and resolved
 * items (invitation answered, task completed) are removed.
 */
export async function syncAppNotifications(
  userId: string,
  userEmail?: string | null
): Promise<AppNotification[]> {
  if (!userId) return []
  const email = userEmail?.trim().toLowerCase() || null
  const now = new Date().toISOString()
  const desired = new Map<string, Omit<AppNotification, 'is_read' | 'created_at'>>()

  const [wsMembers, walletMembers, workspaces, wallets, tasks] = await Promise.all([
    db.workspace_members.toArray().catch(() => []),
    db.wallet_members.toArray().catch(() => []),
    db.workspaces.toArray().catch(() => []),
    db.wallets.toArray().catch(() => []),
    db.tasks.toArray().catch(() => []),
  ])

  for (const m of wsMembers) {
    if (m.status !== 'pending' || !isMine(m, userId, email)) continue
    const parent = workspaces.find(w => w.id === m.workspace_id)
    const id = `workspace_invitation:${m.id}`
    desired.set(id, {
      id,
      user_id: userId,
      kind: 'workspace_invitation',
      entity_id: m.id,
      title: 'Undangan workspace',
      body: parent ? `Anda diundang ke workspace "${parent.name}"` : 'Anda diundang ke workspace tim',
      href: '/app/todo',
    })
  }

  for (const m of walletMembers) {
    if (m.status !== 'pending' || !isMine(m, userId, email)) continue
    const parent = wallets.find(w => w.id === m.wallet_id)
    const id = `wallet_invitation:${m.id}`
    desired.set(id, {
      id,
      user_id: userId,
      kind: 'wallet_invitation',
      entity_id: m.id,
      title: 'Undangan dompet bersama',
      body: parent ? `Anda diundang ke dompet "${parent.name}"` : 'Anda diundang ke dompet bersama',
      href: '/app/finance',
    })
  }

  const endOfToday = new Date()
  endOfToday.setHours(23, 59, 59, 999)
  for (const t of tasks) {
    if (t.deleted_at || t.status === 'completed' || t.status === 'cancelled') continue
    const assigned = t.assignee_id === userId
    const due = t.due_date ? dueDeadline(t.due_date).getTime() <= endOfToday.getTime() : false
    const visible = t.user_id === userId || assigned || Boolean(t.workspace_id)
    if (!visible || (!assigned && !due)) continue
    const id = `task:${t.id}`
    desired.set(id, {
      id,
      user_id: userId,
      kind: 'task',
      entity_id: t.id,
      title: assigned ? 'Tugas untuk Anda' : 'Tugas jatuh tempo',
      body: t.title,
      href: '/app/todo',
    })
  }

  const existing = await db.notifications.where('user_id').equals(userId).toArray()
  const existingById = new Map(existing.map(n => [n.id, n]))
  let changed = false

  for (const want of desired.values()) {
    const prev = existingById.get(want.id)
    if (!prev) {
      await db.notifications.put({ ...want, is_read: false, created_at: now })
      changed = true
    } else if (prev.title !== want.title || prev.body !== want.body || prev.href !== want.href) {
      await db.notifications.put({ ...prev, ...want })
      changed = true
    }
  }
  for (const prev of existing) {
    // C13 reminder notifications are time-based, not derived from
    // pulled rows; keep them (prune after 7 days).
    if (prev.kind === 'reminder') {
      if (Date.now() - new Date(prev.created_at).getTime() > 7 * 24 * 3600_000) {
        await db.notifications.delete(prev.id)
        changed = true
      }
      continue
    }
    if (!desired.has(prev.id)) {
      await db.notifications.delete(prev.id)
      changed = true
    }
  }

  if (changed) emitChanged()
  return listAppNotifications(userId)
}

export async function listAppNotifications(userId: string): Promise<AppNotification[]> {
  const rows = await db.notifications.where('user_id').equals(userId).toArray()
  return rows.sort((a, b) => b.created_at.localeCompare(a.created_at))
}

export async function markNotificationRead(id: string): Promise<void> {
  await db.notifications.update(id, { is_read: true })
  emitChanged()
}

export async function markAllNotificationsRead(userId: string): Promise<void> {
  const rows = await db.notifications.where('user_id').equals(userId).toArray()
  await Promise.all(
    rows.filter(r => !r.is_read).map(r => db.notifications.update(r.id, { is_read: true }))
  )
  emitChanged()
}
