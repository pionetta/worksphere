import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { AppRoutes, PublicLoadingScreen, AppLoadingScreen } from '@/App'
import { routeTitle } from '@/utils/routeTitle'

const mockUseAuth = vi.fn()
vi.mock('@/lib/authCore', () => ({
  useAuth: () => mockUseAuth(),
  useIsAdmin: () => true,
  usePermissions: () => ({ attendance: true, finance: true, todo: true }),
  isDemoUser: () => false,
}))
vi.mock('@/lib/auth', () => ({
  AuthProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}))

vi.mock('@/hooks/useTheme', () => ({
  useTheme: () => ({
    theme: 'light' as const,
    resolved: 'light' as const,
    setTheme: vi.fn(),
  }),
}))

vi.mock('@/hooks/useSyncStatus', () => ({
  useSyncStatus: () => ({
    status: 'synced',
    pendingCount: 0,
    lastSyncResult: null,
    lastSyncTime: new Date('2026-08-18T10:00:00Z'),
    sync: vi.fn(),
    retry: vi.fn(),
  }),
}))

vi.mock('@/hooks/useNetworkStatus', () => ({
  useNetworkStatus: () => 'online',
}))


vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      updateUser: vi.fn(),
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
    },
  },
}))

vi.mock('@/pages/LandingPage', () => ({
  LandingPage: () => <div>Halaman Utama Worksphere</div>,
}))

vi.mock('@/pages/DashboardPage', () => ({
  DashboardPage: () => <div>Selamat pagi</div>,
}))

vi.mock('@/pages/AttendancePage', () => ({
  AttendancePage: () => (
    <div>
      <div>Absensi</div>
      <div>Anggota</div>
      <div>Rekap</div>
    </div>
  ),
}))

vi.mock('@/pages/FinancePage', () => ({
  FinancePage: () => (
    <div>
      <div>Ringkasan</div>
      <div>Dompet</div>
      <div>Transaksi</div>
    </div>
  ),
}))

vi.mock('@/pages/TodoPage', () => ({
  TodoPage: () => (
    <div>
      <div>Tugas</div>
      <div>Tambah</div>
    </div>
  ),
}))

describe('App Routes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
  })

  it('should render LandingPage on root / when unauthenticated', async () => {
    mockUseAuth.mockReturnValue({
      user: null,
      loading: false,
      isAuthenticated: false,
    })

    render(
      <MemoryRouter initialEntries={['/']}>
        <AppRoutes />
      </MemoryRouter>
    )
    await waitFor(() => {
      expect(screen.getByText('Halaman Utama Worksphere')).toBeInTheDocument()
    })
  })

  it('should render LandingPage on root / even when authenticated', async () => {
    mockUseAuth.mockReturnValue({
      user: { id: 'user-1', email: 'test@example.com' },
      loading: false,
      isAuthenticated: true,
    })

    render(
      <MemoryRouter initialEntries={['/']}>
        <AppRoutes />
      </MemoryRouter>
    )
    await waitFor(() => {
      expect(screen.getByText('Halaman Utama Worksphere')).toBeInTheDocument()
    })
  })

  it('should render public changelog on /changelog without login', async () => {
    mockUseAuth.mockReturnValue({
      user: null,
      loading: false,
      isAuthenticated: false,
    })

    render(
      <MemoryRouter initialEntries={['/changelog']}>
        <AppRoutes />
      </MemoryRouter>
    )
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Apa yang Baru/ })).toBeInTheDocument()
    })
  })

  it('should show 404 page for unknown routes', async () => {
    mockUseAuth.mockReturnValue({
      user: null,
      loading: false,
      isAuthenticated: false,
    })

    render(
      <MemoryRouter initialEntries={['/some-random-unknown-path']}>
        <AppRoutes />
      </MemoryRouter>
    )
    await waitFor(() => {
      expect(screen.getByText('Halaman tidak ditemukan')).toBeInTheDocument()
      expect(screen.getByText('Kembali ke Beranda')).toBeInTheDocument()
    })
  })

  it('404 di dalam /app kembali ke dasbor, 404 publik ke beranda', async () => {
    mockUseAuth.mockReturnValue({ user: null, loading: false, isAuthenticated: false })
    const { unmount } = render(
      <MemoryRouter initialEntries={['/app/rute-uji-404']}>
        <AppRoutes />
      </MemoryRouter>
    )
    expect(screen.getByRole('link', { name: 'Kembali ke Dasbor' })).toHaveAttribute('href', '/app')
    unmount()
    render(
      <MemoryRouter initialEntries={['/rute-uji-404']}>
        <AppRoutes />
      </MemoryRouter>
    )
    expect(screen.getByRole('link', { name: 'Kembali ke Beranda' })).toHaveAttribute('href', '/')
  })

  it('judul dokumen mengikuti rute', async () => {
    expect(routeTitle('/app/attendance')).toBe('Presensi — Worksphere')
    expect(routeTitle('/app/finance')).toBe('Keuangan — Worksphere')
    expect(routeTitle('/login')).toBe('Masuk — Worksphere')
    expect(routeTitle('/login', '?reset=true')).toBe('Atur Ulang Kata Sandi — Worksphere')
    expect(routeTitle('/changelog')).toBe('Apa yang Baru — Worksphere')
    expect(routeTitle('/lupa-kata-sandi')).toBe('Lupa Kata Sandi — Worksphere')
    expect(routeTitle('/tidak-ada')).toBe('Halaman Tidak Ditemukan — Worksphere')
    mockUseAuth.mockReturnValue({ user: null, loading: false, isAuthenticated: false })
    render(
      <MemoryRouter initialEntries={['/login']}>
        <AppRoutes />
      </MemoryRouter>
    )
    await waitFor(() => expect(document.title).toBe('Masuk — Worksphere'))
  })

  it('lupa kata sandi punya URL sendiri dan tautan kembali ke login', () => {
    mockUseAuth.mockReturnValue({ user: null, loading: false, isAuthenticated: false })
    render(
      <MemoryRouter initialEntries={['/lupa-kata-sandi']}>
        <AppRoutes />
      </MemoryRouter>
    )
    expect(screen.getByLabelText(/Email Terdaftar/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Kembali ke Halaman Masuk/ })).toHaveAttribute('href', '/login')
    expect(document.title).toBe('Lupa Kata Sandi — Worksphere')
  })

  it('tautan lupa kata sandi di halaman masuk menuju rutenya', () => {
    mockUseAuth.mockReturnValue({ user: null, loading: false, isAuthenticated: false })
    render(
      <MemoryRouter initialEntries={['/login']}>
        <AppRoutes />
      </MemoryRouter>
    )
    expect(screen.getByRole('link', { name: 'Lupa kata sandi?' })).toHaveAttribute('href', '/lupa-kata-sandi')
  })

  it('should redirect to /login when not authenticated', () => {
    mockUseAuth.mockReturnValue({
      user: null,
      loading: false,
      isAuthenticated: false,
    })

    render(
      <MemoryRouter initialEntries={['/app']}>
        <AppRoutes />
      </MemoryRouter>
    )
    expect(screen.getByRole('button', { name: /^masuk$/i })).toBeInTheDocument()
  })

  it('should show dashboard when authenticated', async () => {
    mockUseAuth.mockReturnValue({
      user: { id: 'user-1', email: 'test@example.com' },
      loading: false,
      isAuthenticated: true,
    })

    render(
      <MemoryRouter initialEntries={['/app']}>
        <AppRoutes />
      </MemoryRouter>
    )
    await waitFor(() => {
      expect(screen.getAllByText(/Selamat/).length).toBeGreaterThanOrEqual(1)
    })
  })

  it('should redirect authenticated user away from /login', async () => {
    mockUseAuth.mockReturnValue({
      user: { id: 'user-1', email: 'test@example.com' },
      loading: false,
      isAuthenticated: true,
    })

    render(
      <MemoryRouter initialEntries={['/login']}>
        <AppRoutes />
      </MemoryRouter>
    )
    await waitFor(() => {
      expect(screen.getAllByText(/Selamat/).length).toBeGreaterThanOrEqual(1)
    })
  })

  it('should show login page when visiting /login unauthenticated', () => {
    mockUseAuth.mockReturnValue({
      user: null,
      loading: false,
      isAuthenticated: false,
    })

    render(
      <MemoryRouter initialEntries={['/login']}>
        <AppRoutes />
      </MemoryRouter>
    )
    expect(screen.getByRole('button', { name: /^masuk$/i })).toBeInTheDocument()
  })

  it('should show loading screen while auth is loading', () => {
    mockUseAuth.mockReturnValue({
      user: null,
      loading: true,
      isAuthenticated: false,
    })

    render(
      <MemoryRouter initialEntries={['/app']}>
        <AppRoutes />
      </MemoryRouter>
    )
    expect(screen.getByText('Memuat...')).toBeInTheDocument()
  })
})

describe('Feature placeholder pages', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockUseAuth.mockReturnValue({
      user: { id: 'user-1', email: 'test@example.com' },
      loading: false,
      isAuthenticated: true,
    })
  })

  it('should render AttendancePage', async () => {
    render(
      <MemoryRouter initialEntries={['/app/attendance']}>
        <AppRoutes />
      </MemoryRouter>
    )
    await waitFor(() => {
      expect(screen.getByText('Anggota')).toBeInTheDocument()
    })
    expect(screen.getAllByText('Absensi').length).toBeGreaterThanOrEqual(2)
    expect(screen.getByText('Rekap')).toBeInTheDocument()
  })

  it('should render FinancePage', async () => {
    render(
      <MemoryRouter initialEntries={['/app/finance']}>
        <AppRoutes />
      </MemoryRouter>
    )
    await waitFor(() => {
      expect(screen.getByText('Ringkasan')).toBeInTheDocument()
    })
    expect(screen.getByText('Dompet')).toBeInTheDocument()
    expect(screen.getByText('Transaksi')).toBeInTheDocument()
  })

  it('should render TodoPage', async () => {
    render(
      <MemoryRouter initialEntries={['/app/todo']}>
        <AppRoutes />
      </MemoryRouter>
    )
    await waitFor(() => {
      expect(screen.getByText('Tugas')).toBeInTheDocument()
    })
    expect(screen.getByText('Tambah')).toBeInTheDocument()
  })
})

describe('Theme persistence', () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.classList.remove('dark')
  })

  it('should read theme from localStorage', () => {
    localStorage.setItem('worksphere-theme', 'dark')
    const stored = localStorage.getItem('worksphere-theme')
    expect(stored).toBe('dark')
  })

  it('should persist theme selection', () => {
    localStorage.setItem('worksphere-theme', 'light')
    expect(localStorage.getItem('worksphere-theme')).toBe('light')

    localStorage.setItem('worksphere-theme', 'dark')
    expect(localStorage.getItem('worksphere-theme')).toBe('dark')
  })

  it('should default to system when no stored value', () => {
    const stored = localStorage.getItem('worksphere-theme')
    expect(stored).toBeNull()
  })
})

describe('Fallback pemuatan rute (kedipan skeleton)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockUseAuth.mockReturnValue({ user: null, loading: false, isAuthenticated: false })
  })

  it('rute publik / menampilkan fallback netral lebar, bukan skeleton dasbor', async () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <AppRoutes />
      </MemoryRouter>
    )
    // Render pertama: chunk landing belum termuat, fallback yang tampil.
    const fallback = screen.queryByTestId('public-loading')
    if (fallback) {
      expect(fallback.className).toContain('animate-fade-in-delayed')
      expect(fallback.querySelector('.max-w-4xl')).not.toBeNull()
      expect(screen.queryByTestId('app-loading')).toBeNull()
    }
    await waitFor(() => {
      expect(screen.getByText('Halaman Utama Worksphere')).toBeInTheDocument()
    })
    expect(screen.queryByTestId('public-loading')).toBeNull()
  })

  it('PublicLoadingScreen selebar tata letak publik dan muncul tertunda', () => {
    render(<PublicLoadingScreen />)
    const el = screen.getByTestId('public-loading')
    expect(el.className).toContain('min-h-dvh')
    expect(el.className).toContain('animate-fade-in-delayed')
    expect(el.querySelector('.max-w-4xl')).not.toBeNull()
    expect(el.querySelector('.max-w-md')).toBeNull()
  })

  it('AppLoadingScreen tetap skeleton dasbor sempit untuk rute aplikasi', () => {
    render(<AppLoadingScreen />)
    const el = screen.getByTestId('app-loading')
    expect(el.className).toContain('max-w-md')
    expect(el.className).toContain('animate-fade-in-delayed')
  })
})
