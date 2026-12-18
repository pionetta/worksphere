import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { NotificationBell } from './NotificationBell'
import type { AppNotification } from '@/types'

const items: AppNotification[] = [
  {
    id: 'workspace_invitation:wm1', user_id: 'me', kind: 'workspace_invitation',
    entity_id: 'wm1', title: 'Undangan workspace',
    body: 'Anda diundang ke workspace "Tim SPPG"', href: '/app/todo',
    is_read: false, created_at: '2026-12-18T00:00:00.000Z',
  },
  {
    id: 'task:t1', user_id: 'me', kind: 'task', entity_id: 't1',
    title: 'Tugas untuk Anda', body: 'Siapkan laporan', href: '/app/todo',
    is_read: true, created_at: '2026-12-18T00:00:00.000Z',
  },
]

describe('NotificationBell', () => {
  it('shows unread badge count and lists notifications with parent names', () => {
    render(
      <MemoryRouter>
        <NotificationBell userId="me" initialItems={items} />
      </MemoryRouter>
    )
    expect(screen.getByTestId('notification-badge')).toHaveTextContent('1')
    fireEvent.click(screen.getByRole('button', { name: /Notifikasi, 1 belum dibaca/ }))
    expect(screen.getByText('Anda diundang ke workspace "Tim SPPG"')).toBeInTheDocument()
    expect(screen.getByText('Siapkan laporan')).toBeInTheDocument()
  })

  it('navigates to the relevant page on tap and clears the badge', () => {
    const onNavigate = vi.fn()
    render(
      <MemoryRouter>
        <NotificationBell userId="me" initialItems={items} onNavigate={onNavigate} />
      </MemoryRouter>
    )
    fireEvent.click(screen.getByRole('button', { name: /Notifikasi/ }))
    fireEvent.click(screen.getByText('Anda diundang ke workspace "Tim SPPG"'))
    expect(onNavigate).toHaveBeenCalledWith('/app/todo')
    expect(screen.queryByTestId('notification-badge')).not.toBeInTheDocument()
  })

  it('shows empty state without badge', () => {
    render(
      <MemoryRouter>
        <NotificationBell userId="me" initialItems={[]} />
      </MemoryRouter>
    )
    expect(screen.queryByTestId('notification-badge')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Notifikasi' }))
    expect(screen.getByText('Tidak ada notifikasi')).toBeInTheDocument()
  })
})
