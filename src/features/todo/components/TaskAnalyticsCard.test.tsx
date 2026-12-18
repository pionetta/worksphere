import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { TaskAnalyticsCard } from '@/features/todo/components/TaskAnalyticsCard'
import type { Task } from '@/types'

function makeTask(n: number, status: Task['status']): Task {
  const now = new Date().toISOString()
  return {
    id: `task-${n}`,
    user_id: 'user-1',
    title: `Tugas ${n}`,
    description: null,
    status,
    priority: 'medium',
    category: null,
    due_date: null,
    reminder_at: null,
    completed_at: null,
    created_at: now,
    updated_at: now,
    deleted_at: null,
  }
}

describe('TaskAnalyticsCard (#12)', () => {
  it('menjelaskan bar status dengan legenda berwarna, jumlah, dan persentase', () => {
    const tasks = [
      makeTask(1, 'completed'),
      makeTask(2, 'completed'),
      makeTask(3, 'in_progress'),
      makeTask(4, 'todo'),
    ]
    render(<TaskAnalyticsCard tasks={tasks} />)

    expect(screen.getByText(/Proporsi status tugas/i)).toBeInTheDocument()
    expect(screen.getByText(/Selesai: 2 \(50%\)/i)).toBeInTheDocument()
    expect(screen.getByText(/Sedang dikerjakan: 1 \(25%\)/i)).toBeInTheDocument()
    expect(screen.getByText(/Belum dikerjakan: 1 \(25%\)/i)).toBeInTheDocument()
    expect(
      screen.getByRole('img', { name: /Dari 4 tugas: 2 selesai/i })
    ).toBeInTheDocument()
    expect(screen.getByText(/bukan tingkat kesulitan atau prioritasnya/i)).toBeInTheDocument()
  })
})
