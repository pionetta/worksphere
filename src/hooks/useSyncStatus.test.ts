import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook } from '@testing-library/react'
import { useSyncStatus } from './useSyncStatus'

// Bug #14: AppLayout meneruskan userId null selama akun tertangguh;
// hook tidak boleh menarik data, memproses antrean, atau
// berlangganan realtime dalam keadaan itu.
const pullCloudData = vi.fn(async () => {})
const processSyncQueue = vi.fn(async () => ({
  processed: 0,
  succeeded: 0,
  failed: 0,
}))
const subscribeToUserRealtime = vi.fn(() => () => {})

vi.mock('@/lib/sync/syncEngine', () => ({
  pullCloudData: (...args: unknown[]) => pullCloudData(...(args as [])),
  processSyncQueue: (...args: unknown[]) => processSyncQueue(...(args as [])),
  subscribeToUserRealtime: (...args: unknown[]) => subscribeToUserRealtime(...(args as [])),
  getPendingCount: vi.fn(async () => 0),
  getFailedCount: vi.fn(async () => 0),
  isSyncInProgress: vi.fn(() => false),
  retryFailedItems: vi.fn(async () => ({
    processed: 0,
    succeeded: 0,
    failed: 0,
  })),
}))

vi.mock('@/lib/sync/networkDetector', () => ({
  isOnline: () => true,
  onNetworkChange: () => () => {},
}))

describe('useSyncStatus tanpa pengguna (akun tertangguh)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('tidak menarik data, memproses antrean, atau berlangganan realtime', async () => {
    const { result } = renderHook(() => useSyncStatus(null))
    await result.current.sync()
    await result.current.retry()
    expect(pullCloudData).not.toHaveBeenCalled()
    expect(processSyncQueue).not.toHaveBeenCalled()
    expect(subscribeToUserRealtime).not.toHaveBeenCalled()
  })

  it('pengguna aktif tetap menarik data dan berlangganan realtime', () => {
    renderHook(() => useSyncStatus('pengguna-aktif'))
    expect(pullCloudData).toHaveBeenCalledWith('pengguna-aktif')
    expect(subscribeToUserRealtime).toHaveBeenCalledWith('pengguna-aktif')
  })
})
