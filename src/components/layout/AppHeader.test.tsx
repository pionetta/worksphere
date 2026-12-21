import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import type { User } from '@supabase/supabase-js'
import { AppHeader } from './AppHeader'

vi.mock('./SyncIndicator', () => ({ SyncIndicator: () => null }))
vi.mock('./GlobalSearch', () => ({ GlobalSearch: () => null }))
vi.mock('./NotificationBell', () => ({ NotificationBell: () => null }))

function makeUser(metadata: Record<string, unknown>): User {
  return {
    id: 'demo-user',
    email: 'demo@worksphere.local',
    user_metadata: metadata,
  } as unknown as User
}

describe('AppHeader sapaan', () => {
  it('memakai nama tampilan profil secara utuh, bukan kata pertama saja', () => {
    render(
      <AppHeader
        theme="light"
        onThemeChange={() => {}}
        isDashboard
        user={makeUser({ full_name: 'Pengguna Demo' })}
      />
    )
    expect(screen.getByText('Pengguna Demo')).toBeInTheDocument()
    expect(screen.getByText(/Selamat (Pagi|Siang|Sore|Malam),/)).toBeInTheDocument()
  })

  it('tombol kalender disembunyikan di ponsel sempit agar sapaan tidak tertimpa', () => {
    render(
      <AppHeader
        theme="light"
        onThemeChange={() => {}}
        isDashboard
        user={makeUser({ full_name: 'Pengguna Demo' })}
      />
    )
    expect(screen.getByRole('button', { name: 'Kalender' })).toHaveClass('hidden', 'sm:flex')
    expect(screen.getByText('Pengguna Demo')).toBeInTheDocument()
  })

  it('fallback ke "Pengguna" bila nama profil kosong', () => {
    render(
      <AppHeader
        theme="light"
        onThemeChange={() => {}}
        isDashboard
        user={makeUser({ full_name: '   ' })}
      />
    )
    expect(screen.getByText('Pengguna')).toBeInTheDocument()
  })
})
