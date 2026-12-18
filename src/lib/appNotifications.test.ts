import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { db } from '@/lib/db'
import {
  syncAppNotifications,
  listAppNotifications,
  markNotificationRead,
} from './appNotifications'

const ts = '2026-12-18T00:00:00.000Z'

async function seed() {
  await db.workspaces.put({
    id: 'ws1', owner_id: 'owner', name: 'Tim SPPG', description: null,
    created_at: ts, updated_at: ts,
  })
  await db.workspace_members.put({
    id: 'wm1', workspace_id: 'ws1', user_id: null, role: 'member',
    status: 'pending', invited_email: 'Me@Example.com', created_at: ts, updated_at: ts,
  })
  await db.wallets.put({
    id: 'wal1', user_id: 'owner', name: 'Kas Bersama', type: 'bank',
    initial_balance: 0, note: null, is_active: true, created_at: ts, updated_at: ts,
  })
  await db.wallet_members.put({
    id: 'lm1', wallet_id: 'wal1', user_id: null, role: 'viewer',
    status: 'pending', invited_email: 'me@example.com', created_at: ts, updated_at: ts,
  })
  await db.tasks.put({
    id: 't1', user_id: 'owner', workspace_id: 'ws1', assignee_id: 'me',
    title: 'Siapkan laporan', description: null, status: 'todo', priority: 'high',
    category: null, due_date: null, reminder_at: null, completed_at: null,
    created_at: ts, updated_at: ts, deleted_at: null,
  })
  // Someone else's pending invitation must not notify me.
  await db.workspace_members.put({
    id: 'wm2', workspace_id: 'ws1', user_id: null, role: 'member',
    status: 'pending', invited_email: 'other@example.com', created_at: ts, updated_at: ts,
  })
}

describe('syncAppNotifications', () => {
  beforeEach(async () => {
    await db.delete()
    await db.open()
    await seed()
  })
  afterEach(async () => {
    await db.delete()
  })

  it('creates one notification per pending invitation and assigned task, with parent names', async () => {
    const items = await syncAppNotifications('me', 'me@example.com')
    expect(items).toHaveLength(3)
    expect(items.every(i => !i.is_read)).toBe(true)
    const bodies = items.map(i => i.body).join(' | ')
    expect(bodies).toContain('Tim SPPG')
    expect(bodies).toContain('Kas Bersama')
    expect(bodies).toContain('Siapkan laporan')
    expect(items.find(i => i.kind === 'wallet_invitation')?.href).toBe('/app/finance')
    expect(items.find(i => i.kind === 'workspace_invitation')?.href).toBe('/app/todo')
  })

  it('does not duplicate or resurrect read state on repeated sync', async () => {
    const first = await syncAppNotifications('me', 'me@example.com')
    await markNotificationRead(first[0].id)
    const second = await syncAppNotifications('me', 'me@example.com')
    expect(second).toHaveLength(3)
    expect(second.filter(i => !i.is_read)).toHaveLength(2)
  })

  it('removes notifications when invitation is answered and task completed', async () => {
    await syncAppNotifications('me', 'me@example.com')
    await db.workspace_members.update('wm1', { status: 'accepted', user_id: 'me' })
    await db.tasks.update('t1', { status: 'completed' })
    const items = await syncAppNotifications('me', 'me@example.com')
    expect(items.map(i => i.kind)).toEqual(['wallet_invitation'])
    expect(await listAppNotifications('me')).toHaveLength(1)
  })
})
