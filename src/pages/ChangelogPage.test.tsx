import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ChangelogPage } from '@/pages/ChangelogPage'
import { changelog } from '@/lib/changelog'

describe('ChangelogPage (C15)', () => {
  it('merender semua entri, terbaru di atas, dengan tanggal Indonesia', () => {
    render(
      <MemoryRouter>
        <ChangelogPage />
      </MemoryRouter>
    )
    expect(screen.getByRole('heading', { name: /Apa yang Baru/ })).toBeInTheDocument()
    for (const entry of changelog) {
      expect(screen.getByRole('heading', { name: entry.title })).toBeInTheDocument()
      for (const change of entry.changes) {
        expect(screen.getByText(change)).toBeInTheDocument()
      }
    }
    const headings = screen.getAllByRole('heading', { level: 2 }).map(h => h.textContent)
    expect(headings).toEqual(changelog.map(e => e.title))
    expect(screen.getAllByText('18 Desember 2026').length).toBeGreaterThan(0)
    expect(screen.getByText('17 Desember 2026')).toBeInTheDocument()
  })

  it('data changelog terurut menurun dan tidak kosong', () => {
    expect(changelog.length).toBeGreaterThan(0)
    const dates = changelog.map(e => e.date)
    expect(dates).toEqual([...dates].sort().reverse())
    for (const entry of changelog) {
      expect(entry.changes.length).toBeGreaterThan(0)
    }
  })

  it('tautan kembali ke beranda', () => {
    render(
      <MemoryRouter>
        <ChangelogPage />
      </MemoryRouter>
    )
    expect(screen.getByRole('link', { name: /Kembali ke Beranda/ })).toHaveAttribute('href', '/')
  })
})
