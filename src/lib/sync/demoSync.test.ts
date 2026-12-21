import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { db } from '@/lib/db'
import { DEMO_USER_ID } from '@/lib/demoUser'
import { addToSyncQueue, queueCreate } from './syncHelper'
import { processSyncQueue, pullCloudData } from './syncEngine'

// Mode demo hanya lokal: perubahan demo tidak boleh masuk antrean cloud,
// mesin sinkron tidak boleh berjalan untuk pengguna demo, dan antrean
// demo lama (sebelum penjaga ini) dibersihkan agar indikator tenang.

const { mockUpsert, mockGetUser, mockFrom } = vi.hoisted(() => {
  const mockUpsert = vi.fn()
  const mockGetUser = vi.fn()
  const mockFrom = vi.fn(() => ({
    upsert: mockUpsert,
    delete: vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) }),
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
  }))
  return { mockUpsert, mockGetUser, mockFrom }
})

vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: mockFrom,
    auth: { getUser: mockGetUser },
    channel: vi.fn(),
    removeChannel: vi.fn(),
  },
}))

describe('Sinkronisasi mode demo', () => {
  beforeEach(async () => {
    vi.clearAllMocks()
    await db.delete()
    await db.open()
    mockUpsert.mockResolvedValue({ error: null })
    mockGetUser.mockResolvedValue({ data: { user: null } })
  })

  afterEach(async () => {
    await db.delete()
  })

  it('perubahan demo tidak masuk antrean sinkronisasi', async () => {
    await queueCreate(DEMO_USER_ID, 'transaction', 'demo-tx-1', { amount: 1000 })
    await addToSyncQueue({
      user_id: DEMO_USER_ID,
      operation: 'delete',
      entity: 'task',
      entity_id: 'demo-task-1',
      payload: null,
    })

    expect(await db.sync_queue.count()).toBe(0)
  })

  it('perubahan pengguna asli tetap masuk antrean', async () => {
    await queueCreate('user-asli-1', 'transaction', 'tx-1', { amount: 1000 })

    const items = await db.sync_queue.toArray()
    expect(items).toHaveLength(1)
    expect(items[0].user_id).toBe('user-asli-1')
  })

  it('processSyncQueue demo membersihkan antrean lama tanpa menyentuh cloud', async () => {
    const now = new Date().toISOString()
    await db.sync_queue.add({
      id: 'antrean-demo-lama',
      user_id: DEMO_USER_ID,
      operation: 'create',
      entity: 'transaction',
      entity_id: 'demo-tx-lama',
      payload: { amount: 1000 },
      status: 'failed',
      retry_count: 3,
      last_error: 'gagal',
      created_at: now,
      updated_at: now,
    })

    const result = await processSyncQueue(DEMO_USER_ID)

    expect(result).toEqual({ processed: 0, succeeded: 0, failed: 0, errors: [] })
    expect(await db.sync_queue.count()).toBe(0)
    expect(mockFrom).not.toHaveBeenCalled()
  })

  it('pullCloudData demo tidak memanggil Supabase', async () => {
    await pullCloudData(DEMO_USER_ID)

    expect(mockGetUser).not.toHaveBeenCalled()
    expect(mockFrom).not.toHaveBeenCalled()
  })
})
