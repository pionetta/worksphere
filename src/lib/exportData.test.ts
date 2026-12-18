import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { db } from '@/lib/db'
import { buildDataExport, exportFilename, EXPORT_FORMAT } from './exportData'

const ts = '2026-12-18T00:00:00.000Z'

async function seed() {
  await db.wallets.bulkPut([
    { id: 'w-me', user_id: 'me', name: 'Dompet Saya', type: 'cash', initial_balance: 100000, note: null, is_active: true, created_at: ts, updated_at: ts },
    { id: 'w-other', user_id: 'other', name: 'Dompet Orang', type: 'cash', initial_balance: 999, note: null, is_active: true, created_at: ts, updated_at: ts },
  ])
  await db.transactions.bulkPut([
    { id: 'tx-me', user_id: 'me', wallet_id: 'w-me', category_id: null, type: 'income', amount: 500000, note: 'Bonus project', transaction_date: '2026-12-18', created_at: ts, updated_at: ts, deleted_at: null } as never,
    { id: 'tx-other', user_id: 'other', wallet_id: 'w-other', category_id: null, type: 'income', amount: 1, note: 'Rahasia orang', transaction_date: '2026-12-18', created_at: ts, updated_at: ts, deleted_at: null } as never,
  ])
  await db.tasks.put({
    id: 't-me', user_id: 'me', workspace_id: null, assignee_id: null,
    title: 'Tugas saya', description: null, status: 'todo', priority: 'medium',
    category: null, due_date: null, reminder_at: null, completed_at: null,
    created_at: ts, updated_at: ts, deleted_at: null,
  })
  await db.journal_entries.put({
    id: 'j-me', user_id: 'me', title: 'Catatan', content: 'Isi jurnal',
    type: 'daily', period: '2026-12', category: 'personal', icon_tag: 'star',
    entry_date: '2026-12-18', created_at: ts, updated_at: ts,
  } as never)
}

describe('buildDataExport', () => {
  beforeEach(async () => {
    await db.delete()
    await db.open()
    await seed()
  })
  afterEach(async () => {
    await db.delete()
  })

  it('contains seeded own rows with metadata and counts', async () => {
    const out = await buildDataExport('me', new Date('2026-12-18T12:00:00.000Z'))
    expect(out.format).toBe(EXPORT_FORMAT)
    expect(out.version).toBe(1)
    expect(out.exported_at).toBe('2026-12-18T12:00:00.000Z')
    expect(out.user_id).toBe('me')
    expect(out.counts.wallets).toBe(1)
    expect(out.counts.transactions).toBe(1)
    expect(out.counts.tasks).toBe(1)
    expect(out.counts.journal_entries).toBe(1)
    const wallets = out.data.wallets as Array<{ name: string }>
    expect(wallets[0].name).toBe('Dompet Saya')
    // Round-trip through JSON like reopening the downloaded file.
    const reopened = JSON.parse(JSON.stringify(out))
    expect(reopened.data.transactions[0].note).toBe('Bonus project')
  })

  it('excludes other users data and secrets', async () => {
    const out = await buildDataExport('me')
    const text = JSON.stringify(out)
    expect(text).not.toContain('Dompet Orang')
    expect(text).not.toContain('Rahasia orang')
    expect(text).not.toContain('sync_queue')
    expect(text.toLowerCase()).not.toContain('access_token')
    expect(text.toLowerCase()).not.toContain('password')
  })

  it('filename carries the local date', () => {
    expect(exportFilename(new Date(2026, 11, 18))).toBe('worksphere-data-2026-12-18.json')
  })
})
