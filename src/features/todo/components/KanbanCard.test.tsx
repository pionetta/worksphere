import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { KanbanCard } from './KanbanCard'
import type { Task } from '@/types'

const task: Task = {
  id: 'task-1',
  user_id: 'user-1',
  title: 'Buat Desain Kanban',
  description: 'Desain layout 3 kolom',
  status: 'todo',
  priority: 'high',
  due_date: null,
  category: 'UI/UX',
  reminder_at: null,
  completed_at: null,
  deleted_at: null,
  created_at: '2026-08-20T00:00:00Z',
  updated_at: '2026-08-20T00:00:00Z',
}

describe('KanbanCard aksesibilitas keyboard', () => {
  it('kartu dapat difokus dan dibuka dengan Enter dan Space', () => {
    const onSelect = vi.fn()
    render(<KanbanCard task={task} onSelect={onSelect} onChangeStatus={vi.fn()} />)

    const card = screen.getByRole('button', { name: 'Buka detail tugas: Buat Desain Kanban' })
    card.focus()
    expect(card).toHaveFocus()

    fireEvent.keyDown(card, { key: 'Enter' })
    expect(onSelect).toHaveBeenCalledTimes(1)
    expect(onSelect).toHaveBeenCalledWith(task)

    fireEvent.keyDown(card, { key: ' ' })
    expect(onSelect).toHaveBeenCalledTimes(2)
  })

  it('Enter/Space dan klik pada tombol status tidak ikut membuka detail', () => {
    const onSelect = vi.fn()
    const onChangeStatus = vi.fn()
    render(<KanbanCard task={task} onSelect={onSelect} onChangeStatus={onChangeStatus} />)

    const startButton = screen.getByRole('button', { name: 'Mulai Kerjakan' })
    fireEvent.keyDown(startButton, { key: 'Enter' })
    fireEvent.keyDown(startButton, { key: ' ' })
    expect(onSelect).not.toHaveBeenCalled()

    fireEvent.click(startButton)
    expect(onChangeStatus).toHaveBeenCalledWith('task-1', 'in_progress')
    expect(onSelect).not.toHaveBeenCalled()
  })
})
