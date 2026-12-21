import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { PermissionGuard } from './PermissionGuard'

// Bug #14: penangguhan ditegakkan RLS di server; klien harus
// menampilkan layar tertangguh yang jelas, bukan isi modul.
const authState = {
  isAuthenticated: true,
  loading: false,
  isActive: true,
  signOut: vi.fn(),
}
let isAdmin = false

vi.mock('@/lib/authCore', () => ({
  useAuth: () => authState,
  usePermissions: () => ({ attendance: true, finance: true, todo: true }),
  useIsAdmin: () => isAdmin,
}))

function renderGuard() {
  return render(
    <MemoryRouter>
      <PermissionGuard module="finance">
        <div>Isi modul keuangan</div>
      </PermissionGuard>
    </MemoryRouter>
  )
}

describe('PermissionGuard penangguhan akun', () => {
  beforeEach(() => {
    authState.isAuthenticated = true
    authState.loading = false
    authState.isActive = true
    isAdmin = false
  })

  it('pengguna aktif melihat isi modul', () => {
    renderGuard()
    expect(screen.getByText('Isi modul keuangan')).toBeTruthy()
    expect(screen.queryByText(/Akun Ditangguhkan/)).toBeNull()
  })

  it('pengguna tertangguh melihat layar tertangguh, bukan isi modul', () => {
    authState.isActive = false
    renderGuard()
    expect(screen.getByText(/Akun Ditangguhkan/)).toBeTruthy()
    expect(screen.getByText(/dinonaktifkan sementara/)).toBeTruthy()
    expect(screen.queryByText('Isi modul keuangan')).toBeNull()
  })
})
