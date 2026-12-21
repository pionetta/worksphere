import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { LoginPage } from '@/pages/LoginPage'
import { isEmailFormat } from '@/lib/emailFormat'

const authMocks = vi.hoisted(() => ({
  signIn: vi.fn(),
  signUp: vi.fn(),
  signInWithGoogle: vi.fn(),
  signInDemo: vi.fn(),
  resetPassword: vi.fn(),
  updateUserPassword: vi.fn(),
}))

vi.mock('@/lib/authCore', () => ({
  useAuth: () => authMocks,
}))

vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: vi.fn() } } }),
    },
  },
}))

describe('LoginPage (#14)', () => {
  it('label kolom masuk hanya Email, tanpa janji nomor HP', () => {
    render(
      <MemoryRouter initialEntries={['/login']}>
        <LoginPage />
      </MemoryRouter>
    )
    expect(screen.getByLabelText('Email')).toBeInTheDocument()
    expect(screen.queryByText(/nomor hp/i)).not.toBeInTheDocument()
  })

  it('mengetik nomor HP memberi pesan email dan tidak memanggil backend', async () => {
    authMocks.signIn.mockClear()
    render(
      <MemoryRouter initialEntries={['/login']}>
        <LoginPage />
      </MemoryRouter>
    )
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: '081234567890' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'rahasia1' } })
    fireEvent.click(screen.getByRole('button', { name: /^Masuk$/i }))
    expect(
      await screen.findByText(/Masuk memakai alamat email, bukan nomor HP/i)
    ).toBeInTheDocument()
    expect(authMocks.signIn).not.toHaveBeenCalled()
  })

  it('isEmailFormat menerima email dan menolak nomor HP', () => {
    expect(isEmailFormat('tuan@contoh.com')).toBe(true)
    expect(isEmailFormat('  tuan@contoh.co.id ')).toBe(true)
    expect(isEmailFormat('081234567890')).toBe(false)
    expect(isEmailFormat('+6281234567890')).toBe(false)
    expect(isEmailFormat('bukan-email')).toBe(false)
  })

  it('menyediakan tautan kembali ke halaman utama', () => {
    render(
      <MemoryRouter initialEntries={['/login']}>
        <LoginPage />
      </MemoryRouter>
    )
    const link = screen.getByRole('link', { name: /Kembali ke Halaman Utama/i })
    expect(link).toHaveAttribute('href', '/')
  })

  it('tautan Daftar sekarang mengalihkan ke mode signup (#16)', () => {
    render(
      <MemoryRouter initialEntries={['/login']}>
        <LoginPage />
      </MemoryRouter>
    )
    fireEvent.click(screen.getByRole('button', { name: /Daftar sekarang/i }))
    expect(screen.getByRole('button', { name: /Masuk ke akun/i })).toBeInTheDocument()
  })
})
