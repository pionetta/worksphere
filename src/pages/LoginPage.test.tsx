import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { LoginPage } from '@/pages/LoginPage'

vi.mock('@/lib/authCore', () => ({
  useAuth: () => ({
    signIn: vi.fn(),
    signUp: vi.fn(),
    signInWithGoogle: vi.fn(),
    signInDemo: vi.fn(),
    resetPassword: vi.fn(),
    updateUserPassword: vi.fn(),
  }),
}))

vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: vi.fn() } } }),
    },
  },
}))

describe('LoginPage (#14)', () => {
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
