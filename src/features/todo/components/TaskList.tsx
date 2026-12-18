import { TaskCard } from './TaskCard'
import type { Task, TaskStatus, Subtask } from '@/types'
import { CheckCircle2 } from 'lucide-react'
import { EmptyState } from '@/components/ui/EmptyState'

interface TaskListProps {
  tasks: Task[]
  subtasksMap?: Map<string, Subtask[]>
  assigneeMap?: Map<string, string>
  onTaskClick?: (task: Task) => void
  onStatusChange?: (taskId: string, status: TaskStatus) => void
  onFocusTask?: (task: Task) => void
  emptyTitle?: string
  emptyDescription?: string
  onAddTask?: () => void
}

export function TaskList({
  tasks,
  subtasksMap = new Map(),
  assigneeMap = new Map(),
  onTaskClick,
  onStatusChange,
  onFocusTask,
  emptyTitle = 'Belum ada tugas',
  emptyDescription = 'Tambahkan tugas untuk mulai mengatur pekerjaan Anda.',
  onAddTask,
}: TaskListProps) {
  if (tasks.length === 0) {
    return (
      <EmptyState
        icon={<CheckCircle2 className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />}
        title={emptyTitle}
        description={emptyDescription}
        actionLabel={onAddTask ? 'Buat Tugas Baru' : undefined}
        onAction={onAddTask}
      />
    )
  }

  return (
    <div className="space-y-2">
      {tasks.map(task => (
        <TaskCard
          key={task.id}
          task={task}
          assigneeName={task.assignee_id ? assigneeMap.get(task.assignee_id) : undefined}
          subtasks={subtasksMap.get(task.id)}
          onClick={() => onTaskClick?.(task)}
          onStatusChange={status => onStatusChange?.(task.id, status)}
          onFocus={onFocusTask ? () => onFocusTask(task) : undefined}
        />
      ))}
    </div>
  )
}
