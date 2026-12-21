import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { LoginPage } from '@/pages/LoginPage'
import { mapAuthError } from '@/lib/authErrors'

const mocks = vi.hoisted(() => ({
  signIn: vi.fn(),
  signUp: vi.fn(),
  signInWithGoogle: vi.fn(),
  signInDemo: vi.fn(),
  resetPassword: vi.fn(),
  updateUserPassword: vi.fn(),
}))

vi.mock('@/lib/authCore', () => ({
  useAuth: () => mocks,
}))

vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: vi.fn() } } }),
    },
  },
}))

function renderLogin() {
  return render(
    <MemoryRouter initialEntries={['/login']}>
      <LoginPage />
    </MemoryRouter>
  )
}

describe('LoginPage (#14)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.signIn.mockResolvedValue({ error: null })
  })

  it('menyediakan tautan kembali ke halaman utama', () => {
    renderLogin()
    const link = screen.getByRole('link', { name: /Kembali ke Halaman Utama/i })
    expect(link).toHaveAttribute('href', '/')
  })

  it('tautan Daftar sekarang mengalihkan ke mode signup (#16)', () => {
    renderLogin()
    fireEvent.click(screen.getByRole('button', { name: /Daftar sekarang/i }))
    expect(screen.getByRole('button', { name: /Masuk ke akun/i })).toBeInTheDocument()
  })

  it('submit kosong menampilkan pesan per kolom dan tidak memanggil backend', () => {
    renderLogin()
    fireEvent.click(screen.getByRole('button', { name: /^Masuk$/i }))

    expect(screen.getByText('Email wajib diisi.')).toBeInTheDocument()
    expect(screen.getByText('Kata sandi wajib diisi.')).toBeInTheDocument()
    expect(screen.queryByText(/missing email or phone/i)).not.toBeInTheDocument()
    expect(screen.getByLabelText(/^Email$/i)).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText(/^Email$/i)).toHaveAttribute('aria-describedby', 'email-error')
    expect(screen.getByLabelText(/Kata Sandi/i)).toHaveAttribute('aria-invalid', 'true')
    expect(mocks.signIn).not.toHaveBeenCalled()
  })

  it('error kredensial backend tampil dalam Bahasa Indonesia', async () => {
    mocks.signIn.mockResolvedValue({ error: { message: 'Invalid login credentials' } })
    renderLogin()
    fireEvent.change(screen.getByLabelText(/^Email$/i), {
      target: { value: 'tuan@contoh.com' },
    })
    fireEvent.change(screen.getByLabelText(/Kata Sandi/i), {
      target: { value: 'rahasia1' },
    })
    fireEvent.click(screen.getByRole('button', { name: /^Masuk$/i }))

    await waitFor(() =>
      expect(screen.getByText('Email atau kata sandi salah.')).toBeInTheDocument()
    )
    expect(mocks.signIn).toHaveBeenCalledWith('tuan@contoh.com', 'rahasia1')
  })

  it('error backend tak dikenal tidak membocorkan teks mentah Inggris', async () => {
    mocks.signIn.mockResolvedValue({ error: { message: 'Some raw internal failure xyz' } })
    renderLogin()
    fireEvent.change(screen.getByLabelText(/^Email$/i), {
      target: { value: 'tuan@contoh.com' },
    })
    fireEvent.change(screen.getByLabelText(/Kata Sandi/i), {
      target: { value: 'rahasia1' },
    })
    fireEvent.click(screen.getByRole('button', { name: /^Masuk$/i }))

    await waitFor(() =>
      expect(
        screen.getByText('Terjadi kesalahan saat masuk. Silakan coba lagi.')
      ).toBeInTheDocument()
    )
    expect(screen.queryByText(/raw internal failure/i)).not.toBeInTheDocument()
  })
})

describe('mapAuthError', () => {
  it('memetakan error yang dikenal ke Bahasa Indonesia', () => {
    expect(mapAuthError('Email not confirmed', 'cadangan')).toMatch(/belum terkonfirmasi/i)
    expect(mapAuthError('Too many requests', 'cadangan')).toMatch(/Terlalu banyak percobaan/i)
    expect(mapAuthError('missing email or phone', 'cadangan')).toBe('Email wajib diisi.')
    expect(mapAuthError('User already registered', 'cadangan')).toMatch(/sudah terdaftar/i)
  })

  it('error tak dikenal memakai pesan cadangan', () => {
    expect(mapAuthError('whatever happened', 'Pesan umum.')).toBe('Pesan umum.')
    expect(mapAuthError(undefined, 'Pesan umum.')).toBe('Pesan umum.')
  })
})
