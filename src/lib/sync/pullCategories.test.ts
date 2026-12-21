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

const keeper = { id: 'cat-keeper', user_id: 'me', name: 'Lainnya', type: 'expense', icon: null, is_active: true, created_at: ts, updated_at: ts }

async function seedLocalDuplicate(id: string, queueStatus?: string) {
  await db.categories.put({ ...keeper, id } as never)
  await db.transactions.put({
    id: `tx-${id}`, user_id: 'me', wallet_id: 'wal-1', category_id: id,
    type: 'expense', amount: 1000, transaction_date: '2026-12-18',
    created_at: ts, updated_at: ts,
  } as never)
  if (queueStatus) {
    await db.sync_queue.put({
      id: `q-${id}`, user_id: 'me', operation: 'create', entity: 'category',
      entity_id: id, payload: { ...keeper, id }, status: queueStatus,
      retry_count: 5, last_error: 'duplicate key', created_at: ts, updated_at: ts,
    } as never)
  }
}

describe('pullCloudData local duplicate categories', () => {
  beforeEach(async () => {
    fake.failTables.clear()
    fake.tables = {
      categories: [
        keeper,
        // Another user's same-name category must never be pulled.
        { ...keeper, id: 'cat-other', user_id: 'other' },
      ],
      transactions: [
        { id: 'tx-cat-dup', user_id: 'me', wallet_id: 'wal-1', category_id: 'cat-keeper', type: 'expense', amount: 1000, transaction_date: '2026-12-18', created_at: ts, updated_at: ts },
        { id: 'tx-cat-dup2', user_id: 'me', wallet_id: 'wal-1', category_id: 'cat-keeper', type: 'expense', amount: 1000, transaction_date: '2026-12-18', created_at: ts, updated_at: ts },
      ],
    }
    await db.delete()
    await db.open()
  })

  afterEach(async () => {
    await db.delete()
  })

  it('removes server-deleted duplicates and repoints transactions to the keeper', { timeout: 30000 }, async () => {
    await db.categories.put(keeper as never)
    await seedLocalDuplicate('cat-dup')
    await seedLocalDuplicate('cat-dup2')

    const { pullCloudData } = await import('./syncEngine')
    await pullCloudData('me', 'me@example.com')

    const cats = await db.categories.where('user_id').equals('me').toArray()
    expect(cats.map(c => c.id)).toEqual(['cat-keeper'])
    expect(await db.categories.get('cat-other')).toBeUndefined()
    expect((await db.transactions.get('tx-cat-dup'))?.category_id).toBe('cat-keeper')
    expect((await db.transactions.get('tx-cat-dup2'))?.category_id).toBe('cat-keeper')
  })

  it('removes a duplicate stuck in a failed queue entry and clears that entry', async () => {
    await db.categories.put(keeper as never)
    await seedLocalDuplicate('cat-dup', 'failed')

    const { pullCloudData } = await import('./syncEngine')
    await pullCloudData('me', 'me@example.com')

    expect(await db.categories.get('cat-dup')).toBeUndefined()
    expect(await db.sync_queue.get('q-cat-dup')).toBeUndefined()
    expect((await db.transactions.get('tx-cat-dup'))?.category_id).toBe('cat-keeper')
  })

  it('preserves a pending local category', async () => {
    await db.categories.put(keeper as never)
    await seedLocalDuplicate('cat-pending', 'pending')

    const { pullCloudData } = await import('./syncEngine')
    await pullCloudData('me', 'me@example.com')

    expect(await db.categories.get('cat-pending')).toBeTruthy()
    expect(await db.sync_queue.get('q-cat-pending')).toBeTruthy()
  })

  it('does not overwrite a newer local row with a server row lacking updated_at', async () => {
    const newer = '2026-12-21T10:00:00.000Z'
    await db.categories.put({ ...keeper, name: 'Nama Lokal Baru', updated_at: newer } as never)
    fake.tables.categories = [
      { id: keeper.id, user_id: 'me', name: 'Nama Server Lama', type: 'expense', icon: null, is_active: true, created_at: ts },
    ]

    const { pullCloudData } = await import('./syncEngine')
    await pullCloudData('me', 'me@example.com')

    const local = await db.categories.get(keeper.id)
    expect(local?.name).toBe('Nama Lokal Baru')
    expect(local?.updated_at).toBe(newer)
  })

  it('applies a provably newer server row over the local row', async () => {
    await db.categories.put({ ...keeper, name: 'Nama Lokal Lama' } as never)
    fake.tables.categories = [
      { ...keeper, name: 'Nama Server Baru', updated_at: '2026-12-21T10:00:00.000Z' },
    ]

    const { pullCloudData } = await import('./syncEngine')
    await pullCloudData('me', 'me@example.com')

    expect((await db.categories.get(keeper.id))?.name).toBe('Nama Server Baru')
  })
})
