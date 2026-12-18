import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { getHookCache, setHookCache, clearHookCache } from './hookCache'
import { useWallets } from '@/features/finance/hooks/useWallets'

const wallet = {
  id: 'w1',
  user_id: 'user-1',
  name: 'Dompet Utama',
  type: 'cash',
  initial_balance: 100000,
  balance: 100000,
  note: null,
  created_at: '2026-12-18T00:00:00.000Z',
  updated_at: '2026-12-18T00:00:00.000Z',
}

vi.mock('@/features/finance/services/walletService', () => ({
  getWalletsWithBalance: vi.fn(async () => [wallet]),
  createWallet: vi.fn(),
  updateWallet: vi.fn(),
  deleteWallet: vi.fn(),
}))

describe('hookCache (B9)', () => {
  beforeEach(() => clearHookCache())

  it('menyimpan dan membersihkan cache', () => {
    setHookCache('wallets:user-1', [wallet])
    expect(getHookCache('wallets:user-1')).toEqual([wallet])
    clearHookCache()
    expect(getHookCache('wallets:user-1')).toBeUndefined()
  })

  it('data lokal tercache tampil seketika tanpa loading (tanpa skeleton)', () => {
    setHookCache('wallets:user-1', [wallet])
    const { result } = renderHook(() => useWallets('user-1'))
    // Render pertama: data sudah ada dan loading false, jadi halaman
    // tidak menampilkan skeleton "Memuat dompet...".
    expect(result.current.loading).toBe(false)
    expect(result.current.wallets).toEqual([wallet])
  })

  it('muatan pertama tanpa cache menampilkan loading (skeleton)', async () => {
    const { result } = renderHook(() => useWallets('user-1'))
    expect(result.current.loading).toBe(true)
    expect(result.current.wallets).toEqual([])
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.wallets).toEqual([wallet])
    // Setelah muatan pertama, cache terisi untuk kunjungan berikutnya.
    expect(getHookCache('wallets:user-1')).toEqual([wallet])
  })

  it('cache pengguna lain tidak bocor', () => {
    setHookCache('wallets:user-1', [wallet])
    const { result } = renderHook(() => useWallets('user-2'))
    expect(result.current.loading).toBe(true)
    expect(result.current.wallets).toEqual([])
  })
})
