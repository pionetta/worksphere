import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { FocusMode } from './FocusMode'
import type { Task } from '@/types'

const task: Task = {
  id: 'task-1',
  user_id: 'user-1',
  title: 'Selesaikan laporan',
  description: 'Bab terakhir',
  status: 'in_progress',
  priority: 'high',
  due_date: null,
  category: 'Kerja',
  reminder_at: null,
  completed_at: null,
  deleted_at: null,
  created_at: '2026-12-18T00:00:00Z',
  updated_at: '2026-12-18T00:00:00Z',
}

describe('FocusMode (C14)', () => {
  beforeEach(() => localStorage.clear())

  it('menampilkan tugas layar penuh dengan timer 25:00 dan kontrol mulai/jeda/ulang', () => {
    render(<FocusMode task={task} userId="user-1" onExit={vi.fn()} onComplete={vi.fn()} />)
    expect(screen.getByRole('dialog', { name: /Mode fokus: Selesaikan laporan/ })).toBeTruthy()
    expect(screen.getByText('25:00')).toBeTruthy()
    expect(screen.getByText('Bab terakhir')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: /Mulai Fokus/ }))
    expect(screen.getByRole('button', { name: /Jeda/ })).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: /Jeda/ }))
    expect(screen.getByRole('button', { name: /Lanjut/ })).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: /Ulang/ }))
    expect(screen.getByText('25:00')).toBeTruthy()
    expect(screen.getByRole('button', { name: /Mulai Fokus/ })).toBeTruthy()
  })

  it('durasi bisa diatur lewat preset sebelum mulai', () => {
    render(<FocusMode task={task} userId="user-1" onExit={vi.fn()} onComplete={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: '50 mnt' }))
    expect(screen.getByText('50:00')).toBeTruthy()
  })

  it('tandai selesai dari mode fokus dan keluar kembali ke daftar', () => {
    const onComplete = vi.fn()
    const onExit = vi.fn()
    render(<FocusMode task={task} userId="user-1" onExit={onExit} onComplete={onComplete} />)

    fireEvent.click(screen.getByRole('button', { name: /Tandai Selesai/ }))
    expect(onComplete).toHaveBeenCalledWith(task)

    fireEvent.click(screen.getByRole('button', { name: 'Keluar dari mode fokus' }))
    expect(onExit).toHaveBeenCalled()
  })
})
