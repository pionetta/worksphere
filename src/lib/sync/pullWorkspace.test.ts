import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { db } from '@/lib/db'

// In-memory fake of the PostgREST query builder used by pullCloudData:
// from(table).select('*').eq/ilike/in(...).order(...).range(...)
const fake = vi.hoisted(() => ({
  tables: {} as Record<string, Record<string, unknown>[]>,
  failTables: new Set<string>(),
}))

vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      getUser: vi.fn().mockResolvedValue({
        data: { user: { id: 'me', email: 'me@example.com' } },
      }),
    },
    from: (table: string) => ({
      select: () => {
        const filters: Array<(row: Record<string, unknown>) => boolean> = []
        const chain: any = {
          eq: (col: string, val: unknown) => {
            filters.push(row => row[col] === val)
            return chain
          },
          ilike: (col: string, val: string) => {
            const wanted = val.replace(/\\(.)/g, '$1').toLowerCase()
            filters.push(
              row => String(row[col] ?? '').toLowerCase() === wanted
            )
            return chain
          },
          in: (col: string, vals: unknown[]) => {
            filters.push(row => vals.includes(row[col]))
            return chain
          },
          order: () => chain,
          range: (from: number, to: number) => {
            if (fake.failTables.has(table)) {
              return Promise.resolve({ data: null, error: { message: 'boom' } })
            }
            const rows = (fake.tables[table] ?? [])
              .filter(row => filters.every(f => f(row)))
              .sort((a, b) => String(a.id).localeCompare(String(b.id)))
              .slice(from, to + 1)
            return Promise.resolve({ data: rows, error: null })
          },
        }
        return chain
      },
    }),
  },
}))

const ts = '2026-12-18T00:00:00.000Z'

function seedSharedWorld() {
  fake.tables = {
    workspaces: [
      { id: 'ws-shared', owner_id: 'owner', name: 'Tim', created_at: ts, updated_at: ts },
      { id: 'ws-pending', owner_id: 'owner', name: 'Tim Undangan', created_at: ts, updated_at: ts },
      { id: 'ws-secret', owner_id: 'owner', name: 'Rahasia', created_at: ts, updated_at: ts },
    ],
    workspace_members: [
      // Pending invitation addressed to my email, user_id not yet linked.
      { id: 'wm-invite', workspace_id: 'ws-pending', user_id: null, role: 'member', status: 'pending', invited_email: 'Me@Example.com', created_at: ts, updated_at: ts },
      // Accepted membership in the shared workspace.
      { id: 'wm-me', workspace_id: 'ws-shared', user_id: 'me', role: 'member', status: 'accepted', invited_email: 'me@example.com', created_at: ts, updated_at: ts },
      // Fellow member of the shared workspace.
      { id: 'wm-fellow', workspace_id: 'ws-shared', user_id: 'owner', role: 'admin', status: 'accepted', invited_email: null, created_at: ts, updated_at: ts },
      // Membership of a workspace I do not belong to: must not leak.
      { id: 'wm-secret', workspace_id: 'ws-secret', user_id: 'owner', role: 'admin', status: 'accepted', invited_email: null, created_at: ts, updated_at: ts },
    ],
    wallets: [
      { id: 'wal-shared', user_id: 'owner', name: 'Bersama', type: 'bank', created_at: ts, updated_at: ts },
      { id: 'wal-pending', user_id: 'owner', name: 'Dompet Undangan', type: 'bank', created_at: ts, updated_at: ts },
      { id: 'wal-secret', user_id: 'owner', name: 'Pribadi orang', type: 'bank', created_at: ts, updated_at: ts },
    ],
    wallet_members: [
      { id: 'lm-invite', wallet_id: 'wal-pending', user_id: null, role: 'viewer', status: 'pending', invited_email: 'me@example.com', created_at: ts, updated_at: ts },
      { id: 'lm-me', wallet_id: 'wal-shared', user_id: 'me', role: 'editor', status: 'accepted', invited_email: 'me@example.com', created_at: ts, updated_at: ts },
    ],
    tasks: [
      { id: 'task-shared', user_id: 'owner', workspace_id: 'ws-shared', assignee_id: null, title: 'Tugas tim', created_at: ts, updated_at: ts },
      { id: 'task-assigned', user_id: 'owner', workspace_id: null, assignee_id: 'me', title: 'Untuk saya', created_at: ts, updated_at: ts },
      { id: 'task-secret', user_id: 'owner', workspace_id: 'ws-secret', assignee_id: null, title: 'Bukan untuk saya', created_at: ts, updated_at: ts },
    ],
    transactions: [
      { id: 'tx-shared', user_id: 'owner', wallet_id: 'wal-shared', type: 'expense', amount: 50000, transaction_date: '2026-12-18', created_at: ts, updated_at: ts },
      { id: 'tx-secret', user_id: 'owner', wallet_id: 'wal-secret', type: 'expense', amount: 999, transaction_date: '2026-12-18', created_at: ts, updated_at: ts },
    ],
  }
}

describe('pullCloudData shared workspace/wallet', () => {
  beforeEach(async () => {
    fake.failTables.clear()
    seedSharedWorld()
    await db.delete()
    await db.open()
  })

  afterEach(async () => {
    await db.delete()
  })

  it('pulls pending invitations addressed to my email', { timeout: 30000 }, async () => {
    const { pullCloudData } = await import('./syncEngine')
    await pullCloudData('me', 'me@example.com')

    const invite = await db.workspace_members.get('wm-invite')
    expect(invite?.status).toBe('pending')
    const walletInvite = await db.wallet_members.get('lm-invite')
    expect(walletInvite?.status).toBe('pending')
    // Parent rows are pulled too, so the banner shows the real name.
    expect((await db.workspaces.get('ws-pending'))?.name).toBe('Tim Undangan')
    expect((await db.wallets.get('wal-pending'))?.name).toBe('Dompet Undangan')
  })

  it('removes pending parent rows once the invitation is gone', async () => {
    const { pullCloudData } = await import('./syncEngine')
    await pullCloudData('me', 'me@example.com')
    expect(await db.workspaces.get('ws-pending')).toBeTruthy()
    expect(await db.wallets.get('wal-pending')).toBeTruthy()

    // Invitation declined/revoked remotely: parent name row is cleaned.
    fake.tables.workspace_members = fake.tables.workspace_members.filter(m => m.id !== 'wm-invite')
    fake.tables.wallet_members = fake.tables.wallet_members.filter(m => m.id !== 'lm-invite')
    await pullCloudData('me', 'me@example.com')

    expect(await db.workspaces.get('ws-pending')).toBeUndefined()
    expect(await db.wallets.get('wal-pending')).toBeUndefined()
  })

  it('pulls accepted workspace, fellow members, workspace and assigned tasks', async () => {
    const { pullCloudData } = await import('./syncEngine')
    await pullCloudData('me', 'me@example.com')

    expect((await db.workspaces.get('ws-shared'))?.name).toBe('Tim')
    expect(await db.workspace_members.get('wm-fellow')).toBeTruthy()
    expect((await db.tasks.get('task-shared'))?.title).toBe('Tugas tim')
    expect((await db.tasks.get('task-assigned'))?.title).toBe('Untuk saya')
  })

  it('pulls shared wallet and editor transactions from other users', async () => {
    const { pullCloudData } = await import('./syncEngine')
    await pullCloudData('me', 'me@example.com')

    expect((await db.wallets.get('wal-shared'))?.name).toBe('Bersama')
    expect((await db.transactions.get('tx-shared'))?.amount).toBe(50000)
  })

  it('does not pull rows outside my memberships', async () => {
    const { pullCloudData } = await import('./syncEngine')
    await pullCloudData('me', 'me@example.com')

    expect(await db.workspaces.get('ws-secret')).toBeUndefined()
    expect(await db.workspace_members.get('wm-secret')).toBeUndefined()
    expect(await db.wallets.get('wal-secret')).toBeUndefined()
    expect(await db.tasks.get('task-secret')).toBeUndefined()
    expect(await db.transactions.get('tx-secret')).toBeUndefined()
  })

  it('keeps queued local rows and removes revoked shared rows', async () => {
    const { pullCloudData } = await import('./syncEngine')
    await pullCloudData('me', 'me@example.com')
    expect(await db.transactions.get('tx-shared')).toBeTruthy()

    // A locally queued transaction in the shared wallet must survive.
    await db.transactions.put({
      id: 'tx-local', user_id: 'me', wallet_id: 'wal-shared', type: 'expense',
      amount: 1000, transaction_date: '2026-12-18', created_at: ts, updated_at: ts,
    } as never)
    await db.sync_queue.put({
      id: 'q1', user_id: 'me', operation: 'create', entity: 'transaction',
      entity_id: 'tx-local', payload: { id: 'tx-local' }, status: 'pending',
      retry_count: 0, last_error: null, created_at: ts, updated_at: ts,
    } as never)

    // Membership revoked remotely: shared rows disappear, queued stays.
    fake.tables.wallet_members = fake.tables.wallet_members.filter(m => m.id !== 'lm-me')
    await pullCloudData('me', 'me@example.com')

    expect(await db.transactions.get('tx-shared')).toBeUndefined()
    expect(await db.wallets.get('wal-shared')).toBeUndefined()
    expect(await db.transactions.get('tx-local')).toBeTruthy()
  })

  it('a failed membership fetch deletes nothing', async () => {
    const { pullCloudData } = await import('./syncEngine')
    await pullCloudData('me', 'me@example.com')
    expect(await db.transactions.get('tx-shared')).toBeTruthy()

    fake.failTables.add('wallet_members')
    fake.failTables.add('workspace_members')
    await pullCloudData('me', 'me@example.com')

    expect(await db.transactions.get('tx-shared')).toBeTruthy()
    expect(await db.workspaces.get('ws-shared')).toBeTruthy()
    expect(await db.tasks.get('task-shared')).toBeTruthy()
  })
})
