import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { db } from '@/lib/db'

// Slow upsert so a second concurrent processSyncQueue call overlaps the
// first one while it is still working.
const mockUpsert = vi.fn(
  () => new Promise<{ error: null }>(resolve => setTimeout(() => resolve({ error: null }), 30))
)

vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: vi.fn(() => ({
      upsert: mockUpsert,
      delete: vi.fn().mockReturnValue({
        eq: vi.fn().mockResolvedValue({ error: null }),
      }),
      select: vi.fn(() => ({
        eq: vi.fn().mockReturnThis(),
        ilike: vi.fn().mockReturnThis(),
        then: (resolve: (value: { data: unknown[]; error: null }) => void) =>
          resolve({ data: [], error: null }),
      })),
    })),
    auth: {
      getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'user-1' } } }),
    },
  },
}))

const ts = '2026-12-21T00:00:00.000Z'

async function seedQueueItem() {
  await db.sync_queue.put({
    id: 'q-1',
    user_id: 'user-1',
    operation: 'create',
    entity: 'wallet',
    entity_id: 'w1',
    payload: { id: 'w1', user_id: 'user-1', name: 'Dompet' },
    status: 'pending',
    retry_count: 0,
    last_error: null,
    created_at: ts,
    updated_at: ts,
  } as never)
}

describe('processSyncQueue concurrency guard', () => {
  const originalLocks = (navigator as { locks?: unknown }).locks

  beforeEach(async () => {
    vi.clearAllMocks()
    await db.delete()
    await db.open()
  })

  afterEach(async () => {
    Object.defineProperty(navigator, 'locks', {
      value: originalLocks,
      configurable: true,
    })
    await db.delete()
  })

  it('only one of two concurrent calls processes the queue when Web Locks grant late', async () => {
    // Both requests are granted (after a delay) in this fake, so only
    // the synchronous in-memory guard can keep the second call out.
    Object.defineProperty(navigator, 'locks', {
      value: {
        request: async (
          _name: string,
          _options: unknown,
          callback: (lock: object) => Promise<unknown>
        ) => {
          await new Promise(resolve => setTimeout(resolve, 10))
          return callback({})
        },
      },
      configurable: true,
    })
    const { processSyncQueue, isSyncInProgress } = await import('@/lib/sync/syncEngine')
    await seedQueueItem()

    const first = processSyncQueue('user-1')
    // Guard is claimed synchronously, before any await resolves.
    expect(isSyncInProgress()).toBe(true)
    const second = processSyncQueue('user-1')
    const [result1, result2] = await Promise.all([first, second])

    expect(result1.processed).toBe(1)
    expect(result1.succeeded).toBe(1)
    expect(result2).toEqual({ processed: 0, succeeded: 0, failed: 0, errors: [] })
    expect(mockUpsert).toHaveBeenCalledTimes(1)
    expect(isSyncInProgress()).toBe(false)
  })

  it('only one of two concurrent calls processes the queue without Web Locks', async () => {
    Object.defineProperty(navigator, 'locks', {
      value: undefined,
      configurable: true,
    })
    const { processSyncQueue } = await import('@/lib/sync/syncEngine')
    await seedQueueItem()

    const [result1, result2] = await Promise.all([
      processSyncQueue('user-1'),
      processSyncQueue('user-1'),
    ])

    expect(result1.processed + result2.processed).toBe(1)
    expect(mockUpsert).toHaveBeenCalledTimes(1)
  })

  it('guard is released after a lock failure fallback completes', async () => {
    Object.defineProperty(navigator, 'locks', {
      value: {
        request: async () => {
          throw new Error('locks unavailable')
        },
      },
      configurable: true,
    })
    const { processSyncQueue, isSyncInProgress } = await import('@/lib/sync/syncEngine')
    await seedQueueItem()

    const [result1, result2] = await Promise.all([
      processSyncQueue('user-1'),
      processSyncQueue('user-1'),
    ])

    expect(result1.processed + result2.processed).toBe(1)
    expect(mockUpsert).toHaveBeenCalledTimes(1)
    expect(isSyncInProgress()).toBe(false)
  })
})

describe('shouldApplyRemoteRow', () => {
  it('keeps a newer local row when the server row has no updated_at', async () => {
    const { shouldApplyRemoteRow } = await import('@/lib/sync/syncEngine')
    expect(shouldApplyRemoteRow({ updated_at: '2026-12-21T10:00:00.000Z' }, {})).toBe(false)
    expect(
      shouldApplyRemoteRow({ updated_at: '2026-12-21T10:00:00.000Z' }, { updated_at: null })
    ).toBe(false)
    expect(
      shouldApplyRemoteRow(
        { updated_at: '2026-12-21T10:00:00.000Z' },
        { updated_at: 'bukan-tanggal' }
      )
    ).toBe(false)
  })

  it('applies only provably newer server rows', async () => {
    const { shouldApplyRemoteRow } = await import('@/lib/sync/syncEngine')
    const local = { updated_at: '2026-12-21T10:00:00.000Z' }
    expect(shouldApplyRemoteRow(local, { updated_at: '2026-12-21T11:00:00.000Z' })).toBe(true)
    expect(shouldApplyRemoteRow(local, { updated_at: '2026-12-21T09:00:00.000Z' })).toBe(false)
    expect(shouldApplyRemoteRow(local, { updated_at: local.updated_at })).toBe(false)
    expect(shouldApplyRemoteRow(undefined, { updated_at: '2026-12-21T09:00:00.000Z' })).toBe(true)
    expect(shouldApplyRemoteRow({}, { updated_at: '2026-12-21T09:00:00.000Z' })).toBe(true)
  })
})
