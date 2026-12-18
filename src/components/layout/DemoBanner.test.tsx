import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import type { User } from '@supabase/supabase-js'
import { DemoBanner } from './DemoBanner'
import { DEMO_USER } from '@/lib/authCore'

describe('DemoBanner (C16)', () => {
  it('menampilkan label Mode Demo untuk akun demo', () => {
    render(<DemoBanner user={DEMO_USER} />)
    expect(screen.getByRole('status')).toHaveTextContent(
      'Mode Demo — data contoh'
    )
  })

  it('tidak tampil untuk pengguna biasa', () => {
    const user = { ...DEMO_USER, id: 'user-asli-1' } as User
    const { container } = render(<DemoBanner user={user} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('tidak tampil saat belum masuk', () => {
    const { container } = render(<DemoBanner user={null} />)
    expect(container).toBeEmptyDOMElement()
  })
})
