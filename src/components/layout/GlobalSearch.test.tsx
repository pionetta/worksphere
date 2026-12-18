import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { GlobalSearch } from './GlobalSearch'
import type { SearchGroup } from '@/lib/globalSearch'

const groups: SearchGroup[] = [
  {
    kind: 'transaction',
    label: 'Transaksi',
    items: [
      { id: 'tx1', kind: 'transaction', title: 'Kopi pagi', subtitle: '-Rp25.000 · 2026-12-18', href: '/app/finance?tab=transaksi' },
    ],
  },
  {
    kind: 'task',
    label: 'Tugas',
    items: [
      { id: 't1', kind: 'task', title: 'Beli kopi', subtitle: 'Tanpa tenggat', href: '/app/todo' },
    ],
  },
]

describe('GlobalSearch', () => {
  it('opens with Ctrl+K and shows grouped results', () => {
    render(
      <MemoryRouter>
        <GlobalSearch userId="me" initialGroups={groups} />
      </MemoryRouter>
    )
    fireEvent.keyDown(document, { key: 'k', ctrlKey: true })
    expect(screen.getByLabelText('Kata kunci pencarian')).toBeInTheDocument()
    expect(screen.getByText('Transaksi')).toBeInTheDocument()
    expect(screen.getByText('Kopi pagi')).toBeInTheDocument()
    expect(screen.getByText('Beli kopi')).toBeInTheDocument()
  })

  it('navigates to the relevant page on tap', () => {
    const onNavigate = vi.fn()
    render(
      <MemoryRouter>
        <GlobalSearch userId="me" initialGroups={groups} onNavigate={onNavigate} />
      </MemoryRouter>
    )
    fireEvent.click(screen.getByRole('button', { name: 'Pencarian' }))
    fireEvent.click(screen.getByText('Beli kopi'))
    expect(onNavigate).toHaveBeenCalledWith('/app/todo')
  })

  it('shows empty state for unmatched query', () => {
    render(
      <MemoryRouter>
        <GlobalSearch userId="me" initialGroups={[]} />
      </MemoryRouter>
    )
    fireEvent.click(screen.getByRole('button', { name: 'Pencarian' }))
    fireEvent.change(screen.getByLabelText('Kata kunci pencarian'), {
      target: { value: 'tidakada' },
    })
    expect(screen.getByText(/Tidak ada hasil/)).toBeInTheDocument()
  })
})
