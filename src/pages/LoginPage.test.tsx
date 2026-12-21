import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { LoginPage } from '@/pages/LoginPage'
import { mapAuthError } from '@/lib/authErrors'
import { isEmailFormat } from '@/lib/emailFormat'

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

  it('label kolom masuk hanya Email, tanpa janji nomor HP', () => {
    renderLogin()
    expect(screen.getByLabelText('Email')).toBeInTheDocument()
    expect(screen.queryByText(/nomor hp/i)).not.toBeInTheDocument()
  })

  it('mengetik nomor HP memberi pesan email dan tidak memanggil backend', async () => {
    renderLogin()
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: '081234567890' } })
    fireEvent.change(screen.getByLabelText('Kata Sandi'), { target: { value: 'rahasia1' } })
    fireEvent.click(screen.getByRole('button', { name: /^Masuk$/i }))
    expect(
      await screen.findByText(/Masuk memakai alamat email, bukan nomor HP/i)
    ).toBeInTheDocument()
    expect(mocks.signIn).not.toHaveBeenCalled()
  })

  it('isEmailFormat menerima email dan menolak nomor HP', () => {
    expect(isEmailFormat('tuan@contoh.com')).toBe(true)
    expect(isEmailFormat('  tuan@contoh.co.id ')).toBe(true)
    expect(isEmailFormat('081234567890')).toBe(false)
    expect(isEmailFormat('+6281234567890')).toBe(false)
    expect(isEmailFormat('bukan-email')).toBe(false)
  })

  it('menyediakan tautan kembali ke halaman utama', () => {
    renderLogin()
    const link = screen.getByRole('link', { name: /Kembali ke Halaman Utama/i })
    expect(link).toHaveAttribute('href', '/')
  })

  it('target sentuh tautan dan tombol Google/Demo minimal 44px', () => {
    renderLogin()
    expect(screen.getByRole('link', { name: /Lupa kata sandi/ })).toHaveClass('min-h-[44px]')
    expect(screen.getByRole('button', { name: /Daftar sekarang/i })).toHaveClass('min-h-[44px]')
    expect(screen.getByRole('button', { name: /Masuk dengan Google/ })).toHaveClass('min-h-[44px]')
    expect(screen.getByRole('button', { name: /Coba Mode Demo/ })).toHaveClass('min-h-[44px]')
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

  it('galat per kolom tidak basi setelah pindah ke lupa kata sandi dan kembali', () => {
    const { rerender } = renderLogin()
    fireEvent.click(screen.getByRole('button', { name: /^Masuk$/i }))
    expect(screen.getByText('Email wajib diisi.')).toBeInTheDocument()
    expect(screen.getByText('Kata sandi wajib diisi.')).toBeInTheDocument()

    rerender(
      <MemoryRouter initialEntries={['/lupa-kata-sandi']}>
        <LoginPage initialMode="forgot_password" />
      </MemoryRouter>
    )
    expect(screen.queryByText('Email wajib diisi.')).not.toBeInTheDocument()
    expect(screen.queryByText('Kata sandi wajib diisi.')).not.toBeInTheDocument()

    rerender(
      <MemoryRouter initialEntries={['/login']}>
        <LoginPage />
      </MemoryRouter>
    )
    expect(screen.queryByText('Email wajib diisi.')).not.toBeInTheDocument()
    expect(screen.queryByText('Kata sandi wajib diisi.')).not.toBeInTheDocument()
    expect(screen.getByLabelText(/Kata Sandi/i)).not.toHaveAttribute('aria-invalid')

    // Mengisi email sah juga tidak menghidupkan kembali galat lama.
    fireEvent.change(screen.getByLabelText(/^Email$/i), {
      target: { value: 'tuan@contoh.com' },
    })
    expect(screen.queryByText('Kata sandi wajib diisi.')).not.toBeInTheDocument()
  })

  it('galat formulir lupa kata sandi bersih saat kolom diisi dan saat kembali ke login', () => {
    const { rerender } = render(
      <MemoryRouter initialEntries={['/lupa-kata-sandi']}>
        <LoginPage initialMode="forgot_password" />
      </MemoryRouter>
    )
    fireEvent.click(screen.getByRole('button', { name: /Kirim Tautan Pemulihan/i }))
    expect(screen.getByText('Masukkan alamat email Anda terlebih dahulu.')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText(/Email Terdaftar/i), {
      target: { value: 'tuan@contoh.com' },
    })
    expect(
      screen.queryByText('Masukkan alamat email Anda terlebih dahulu.')
    ).not.toBeInTheDocument()

    // Galat formulir mode sebelumnya juga tidak terbawa saat pindah rute.
    fireEvent.change(screen.getByLabelText(/Email Terdaftar/i), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: /Kirim Tautan Pemulihan/i }))
    expect(screen.getByText('Masukkan alamat email Anda terlebih dahulu.')).toBeInTheDocument()
    rerender(
      <MemoryRouter initialEntries={['/login']}>
        <LoginPage />
      </MemoryRouter>
    )
    expect(
      screen.queryByText('Masukkan alamat email Anda terlebih dahulu.')
    ).not.toBeInTheDocument()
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
  it('nomor HP dari login tidak terbawa ke lupa kata sandi, email sah tetap terbawa', () => {
    const { rerender } = renderLogin()
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: '081234567890' } })

    rerender(
      <MemoryRouter initialEntries={['/lupa-kata-sandi']}>
        <LoginPage initialMode="forgot_password" />
      </MemoryRouter>
    )
    expect(screen.getByLabelText(/email/i)).toHaveValue('')

    rerender(
      <MemoryRouter initialEntries={['/login']}>
        <LoginPage />
      </MemoryRouter>
    )
    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'tuan@contoh.com' },
    })
    rerender(
      <MemoryRouter initialEntries={['/lupa-kata-sandi']}>
        <LoginPage initialMode="forgot_password" />
      </MemoryRouter>
    )
    expect(screen.getByLabelText(/email/i)).toHaveValue('tuan@contoh.com')
  })
})
