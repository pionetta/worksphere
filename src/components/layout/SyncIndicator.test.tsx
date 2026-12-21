import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { SyncIndicator, OfflineBanner } from './SyncIndicator'

describe('SyncIndicator', () => {
  it('shows synced label with relative time', () => {
    render(
      <SyncIndicator
        syncStatus="synced"
        networkStatus="online"
        pendingCount={0}
        lastSyncTime={new Date(Date.now() - 5 * 60 * 1000)}
      />
    )
    expect(screen.getByRole('status')).toHaveTextContent(/Tersinkron ·/)
    expect(screen.getByRole('status')).toHaveAttribute('aria-live', 'polite')
  })

  it('label teks hanya tampil di layar lebar, ikon saja di ponsel', () => {
    render(<SyncIndicator syncStatus="synced" networkStatus="online" pendingCount={0} />)
    expect(screen.getByRole('status')).toHaveClass('hidden', 'sm:inline')
    expect(screen.getByRole('button', { name: /Status sinkronisasi/ })).toHaveClass(
      'min-h-[44px]',
      'min-w-[44px]'
    )
  })

  it('shows waiting-for-network label when offline', () => {
    render(<SyncIndicator syncStatus="offline" networkStatus="offline" pendingCount={0} />)
    expect(screen.getByText('Menunggu jaringan')).toBeInTheDocument()
  })

  it('shows syncing label', () => {
    render(<SyncIndicator syncStatus="syncing" networkStatus="online" pendingCount={0} />)
    expect(screen.getByText('Menyinkronkan…')).toBeInTheDocument()
  })

  it('shows error label and retry in detail', () => {
    const onRetry = vi.fn()
    render(
      <SyncIndicator syncStatus="error" networkStatus="online" pendingCount={2} onRetry={onRetry} />
    )
    expect(screen.getByText('Gagal sinkron')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Status sinkronisasi/ }))
    expect(screen.getByText('2 perubahan menunggu dikirim ke server.')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Coba lagi'))
    expect(onRetry).toHaveBeenCalled()
  })

  it('shows pending count label', () => {
    render(<SyncIndicator syncStatus="pending" networkStatus="online" pendingCount={5} />)
    expect(screen.getByText('5 menunggu sinkron')).toBeInTheDocument()
  })

  it('detail shows last synced time', () => {
    render(
      <SyncIndicator
        syncStatus="synced"
        networkStatus="online"
        pendingCount={0}
        lastSyncTime={new Date(Date.now() - 60 * 1000)}
      />
    )
    fireEvent.click(screen.getByRole('button', { name: /Status sinkronisasi/ }))
    expect(screen.getByText(/Terakhir tersinkron/)).toBeInTheDocument()
    expect(screen.getByText('Tidak ada perubahan yang menunggu.')).toBeInTheDocument()
  })

  it('offline wins over syncing', () => {
    render(<SyncIndicator syncStatus="syncing" networkStatus="offline" pendingCount={3} />)
    expect(screen.getByText('Menunggu jaringan')).toBeInTheDocument()
  })
})

describe('OfflineBanner', () => {
  it('should render nothing when online', () => {
    const { container } = render(<OfflineBanner isOnline={true} />)
    expect(container.innerHTML).toBe('')
  })

  it('should render banner when offline', () => {
    render(<OfflineBanner isOnline={false} />)
    expect(
      screen.getByText('Offline — perubahan akan disinkronkan saat online.')
    ).toBeInTheDocument()
  })
})
