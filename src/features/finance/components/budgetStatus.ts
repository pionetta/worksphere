const THRESHOLD_WARNING = 80

export type BudgetStatus = 'normal' | 'warning' | 'exceeded'

export function getBudgetStatus(spent: number, budget: number): BudgetStatus {
  if (budget <= 0) return 'normal'
  const percent = (spent / budget) * 100
  if (percent >= 100) return 'exceeded'
  if (percent >= THRESHOLD_WARNING) return 'warning'
  return 'normal'
}

export const STATUS_CONFIG: Record<
  BudgetStatus,
  { label: string; variant: 'success' | 'warning' | 'danger' }
> = {
  normal: { label: 'Normal', variant: 'success' },
  warning: { label: 'Hampir habis', variant: 'warning' },
  exceeded: { label: 'Terlampaui', variant: 'danger' },
}

