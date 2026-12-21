import * as taskRepo from '@/features/todo/repositories/taskRepository'
import { isOverdue } from '@/features/todo/services/taskService'
import { dueDeadline } from '@/utils/date'
import type { Task } from '@/types'

export interface TaskStats {
  total: number
  todo: number
  inProgress: number
  completed: number
  cancelled: number
  overdue: number
}

export async function getTaskStats(userId: string): Promise<TaskStats> {
  const tasks = await taskRepo.listTasks(userId)
  return calculateStats(tasks)
}

export function calculateStats(tasks: Task[], now: Date = new Date()): TaskStats {
  return {
    total: tasks.length,
    todo: tasks.filter(t => t.status === 'todo').length,
    inProgress: tasks.filter(t => t.status === 'in_progress').length,
    completed: tasks.filter(t => t.status === 'completed').length,
    cancelled: tasks.filter(t => t.status === 'cancelled').length,
    overdue: tasks.filter(t => isOverdue(t, now)).length,
  }
}

export function getUpcomingDeadlines(tasks: Task[], days = 7, now: Date = new Date()): Task[] {
  const future = new Date(now.getTime() + days * 24 * 60 * 60 * 1000)
  return tasks
    .filter(t => {
      if (!t.due_date || t.status === 'completed' || t.status === 'cancelled' || t.deleted_at) {
        return false
      }
      // Batas akhir hari lokal: tugas hari ini tetap masuk sepanjang hari.
      const deadline = dueDeadline(t.due_date)
      return deadline >= now && deadline <= future
    })
    .sort((a, b) => dueDeadline(a.due_date!).getTime() - dueDeadline(b.due_date!).getTime())
}
