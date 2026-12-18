import type { ReactNode } from 'react'
import { cn } from '@/utils/cn'
import { Button } from './Button'
import { Inbox, Plus } from 'lucide-react'

interface EmptyStateProps {
  icon?: ReactNode
  title: string
  description?: string
  /** Custom action node. Takes precedence over actionLabel/onAction. */
  action?: ReactNode
  /** Label for the built-in primary action button. */
  actionLabel?: string
  /** Handler for the built-in primary action button. */
  onAction?: () => void
  className?: string
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  actionLabel,
  onAction,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center py-12 px-4 text-center animate-fade-in-up',
        className
      )}
    >
      <div className="w-14 h-14 rounded-[20px] bg-[#EBF0F7] dark:bg-slate-800/90 border border-white dark:border-white/10 shadow-[6px_6px_16px_rgba(163,177,198,0.45),-6px_-6px_16px_rgba(255,255,255,0.9)] dark:shadow-[6px_6px_16px_rgba(0,0,0,0.5),-6px_-6px_16px_rgba(255,255,255,0.05)] flex items-center justify-center mb-4">
        {icon || <Inbox className="w-6 h-6 text-gray-400" />}
      </div>
      <h3 className="text-sm font-bold text-gray-900 dark:text-gray-100">{title}</h3>
      {description && (
        <p className="mt-1.5 text-sm text-gray-500 dark:text-gray-400 max-w-sm leading-relaxed">
          {description}
        </p>
      )}
      {action ? (
        <div className="mt-5">{action}</div>
      ) : actionLabel && onAction ? (
        <Button size="sm" onClick={onAction} icon={<Plus className="w-4 h-4" />} className="mt-5">
          {actionLabel}
        </Button>
      ) : null}
    </div>
  )
}
