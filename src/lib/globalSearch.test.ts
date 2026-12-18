import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { db } from '@/lib/db'
import { searchGlobal } from './globalSearch'

const ts = '2026-12-18T00:00:00.000Z'

async function seed() {
  await db.transactions.bulkPut([
    { id: 'tx-me', user_id: 'me', wallet_id: 'w-me', category_id: null, type: 'expense', amount: 25000, note: 'Kopi pagi', transaction_date: '2026-12-18', created_at: ts, updated_at: ts, deleted_at: null } as never,
    { id: 'tx-other', user_id: 'other', wallet_id: 'w-other', category_id: null, type: 'expense', amount: 1, note: 'Kopi rahasia', transaction_date: '2026-12-18', created_at: ts, updated_at: ts, deleted_at: null } as never,
    { id: 'tx-shared', user_id: 'other', wallet_id: 'w-shared', category_id: null, type: 'expense', amount: 50000, note: 'Kopi bersama', transaction_date: '2026-12-18', created_at: ts, updated_at: ts, deleted_at: null } as never,
  ])
  await db.wallet_members.put({
    id: 'lm-me', wallet_id: 'w-shared', user_id: 'me', invited_email: null,
    role: 'editor', status: 'accepted', created_at: ts, updated_at: ts,
  } as never)
  await db.tasks.bulkPut([
    { id: 't-me', user_id: 'me', workspace_id: null, assignee_id: null, title: 'Beli kopi', description: null, status: 'todo', priority: 'medium', category: null, due_date: null, reminder_at: null, completed_at: null, created_at: ts, updated_at: ts, deleted_at: null },
    { id: 't-other', user_id: 'other', workspace_id: null, assignee_id: null, title: 'Kopi orang lain', description: null, status: 'todo', priority: 'medium', category: null, due_date: null, reminder_at: null, completed_at: null, created_at: ts, updated_at: ts, deleted_at: null },
  ])
  await db.journal_entries.put({
    id: 'j-me', user_id: 'me', title: 'Catatan kopi', content: 'Enak',
    type: 'daily', period: '2026-12', category: 'personal', icon_tag: 'star',
    entry_date: '2026-12-18', created_at: ts, updated_at: ts,
  } as never)
  await db.members.put({
    id: 'm-me', user_id: 'me', name: 'Kopiah', note: null, is_active: true,
    created_at: ts, updated_at: ts,
  })
  await db.wallets.put({
    id: 'w-me', user_id: 'me', name: 'Dompet Kopi', type: 'cash',
    initial_balance: 0, note: null, is_active: true, created_at: ts, updated_at: ts,
  })
  await db.categories.put({
    id: 'c-me', user_id: 'me', name: 'Kopi & Teh', type: 'expense', icon: null,
    is_active: true, created_at: ts, updated_at: ts,
  })
}

describe('searchGlobal', () => {
  beforeEach(async () => {
    await db.delete()
    await db.open()
    await seed()
  })
  afterEach(async () => {
    await db.delete()
  })

  it('groups seeded matches across kinds with navigation targets', async () => {
    const groups = await searchGlobal('me', 'kopi')
    const kinds = groups.map(g => g.kind)
    expect(kinds).toEqual(
      expect.arrayContaining(['transaction', 'task', 'journal', 'member', 'wallet', 'category']),
    )
    const tx = groups.find(g => g.kind === 'transaction')!
    expect(tx.items.map(i => i.title)).toEqual(
      expect.arrayContaining(['Kopi pagi', 'Kopi bersama']),
    )
    expect(tx.items[0].href).toBe('/app/finance?tab=transaksi')
    const task = groups.find(g => g.kind === 'task')!
    expect(task.items[0].href).toBe('/app/todo')
  })

  it('excludes other users data that is not shared', async () => {
    const groups = await searchGlobal('me', 'kopi')
    const titles = groups.flatMap(g => g.items.map(i => i.title))
    expect(titles).not.toContain('Kopi rahasia')
    expect(titles).not.toContain('Kopi orang lain')
  })

  it('returns empty for short or unmatched queries', async () => {
    expect(await searchGlobal('me', 'k')).toEqual([])
    expect(await searchGlobal('me', 'tidakada')).toEqual([])
  })
})
