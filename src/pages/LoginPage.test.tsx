import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { LoginPage } from '@/pages/LoginPage'

vi.mock('@/lib/auth', () => ({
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
})
