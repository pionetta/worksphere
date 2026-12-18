import type { Transaction } from '@/types'

// ─── Chart Data Types ────────────────────────────────────────────────────────

export interface DailyAmount {
  date: string
  label: string
  amount: number
}

export interface CategoryAmount {
  categoryId: string
  categoryName: string
  amount: number
  percentage: number
}

export interface IncomeExpenseByDay {
  incomeByDay: DailyAmount[]
  expenseByDay: DailyAmount[]
}

// ─── Pure Aggregation Functions ──────────────────────────────────────────────

/**
 * Aggregate transactions into daily income/expense buckets for a given month.
 * Only non-deleted, non-transfer, non-adjustment transactions are included.
 */
export function aggregateIncomeExpenseByDay(
  transactions: Transaction[],
  year: number,
  month: number
): IncomeExpenseByDay {
  const daysInMonth = new Date(year, month, 0).getDate()
  const monthPrefix = `${year}-${String(month).padStart(2, '0')}`

  const incomeMap = new Map<string, number>()
  const expenseMap = new Map<string, number>()

  for (const t of transactions) {
    if (t.deleted_at !== null) continue
    if (!t.transaction_date.startsWith(monthPrefix)) continue
    if (t.type !== 'income' && t.type !== 'expense') continue

    const datePart = t.transaction_date.split('T')[0]
    const day = datePart.split('-')[2]
    if (!day) continue
    if (t.type === 'income') {
      incomeMap.set(day, (incomeMap.get(day) ?? 0) + t.amount)
    } else {
      expenseMap.set(day, (expenseMap.get(day) ?? 0) + t.amount)
    }
  }

  const incomeByDay: DailyAmount[] = []
  const expenseByDay: DailyAmount[] = []

  for (let d = 1; d <= daysInMonth; d++) {
    const dayStr = String(d).padStart(2, '0')
    incomeByDay.push({
      date: dayStr,
      label: String(d),
      amount: incomeMap.get(dayStr) ?? 0,
    })
    expenseByDay.push({
      date: dayStr,
      label: String(d),
      amount: expenseMap.get(dayStr) ?? 0,
    })
  }

  return { incomeByDay, expenseByDay }
}

/**
 * Aggregate expense transactions by category.
 * Returns sorted by amount descending with percentage.
 * Only non-deleted, expense-only transactions are included.
 */
export function aggregateExpenseByCategory(
  transactions: Transaction[],
  categoryMap: Record<string, string>
): CategoryAmount[] {
  const categoryTotals = new Map<string, number>()
  let total = 0

  for (const t of transactions) {
    if (t.deleted_at !== null) continue
    if (t.type !== 'expense') continue

    const catId = t.category_id ?? '__uncategorized__'
    categoryTotals.set(catId, (categoryTotals.get(catId) ?? 0) + t.amount)
    total += t.amount
  }

  const result: CategoryAmount[] = []
  for (const [catId, amount] of categoryTotals) {
    result.push({
      categoryId: catId,
      categoryName:
        catId === '__uncategorized__' ? 'Tanpa Kategori' : (categoryMap[catId] ?? 'Lainnya'),
      amount,
      percentage: total > 0 ? Math.round((amount / total) * 100) : 0,
    })
  }

  result.sort((a, b) => b.amount - a.amount)
  return result
}

// ─── Arus Kas 30 Hari Terakhir (C11) ─────────────────────────────────────────

export interface CashflowDay {
  date: string // YYYY-MM-DD (tanggal lokal)
  label: string // mis. "18 Des"
  income: number
  expense: number
}

const MONTHS_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']

function addDaysISO(iso: string, delta: number): string {
  const [y, m, d] = iso.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d + delta))
  return dt.toISOString().slice(0, 10)
}

/**
 * Agregasi pemasukan vs pengeluaran per hari untuk 30 hari terakhir,
 * berakhir pada `endDateISO` (tanggal lokal hari ini, inklusif).
 * Hanya transaksi income/expense yang tidak terhapus; transfer dan
 * penyesuaian tidak dihitung sebagai arus kas.
 */
export function aggregateCashflowLast30Days(
  transactions: Transaction[],
  endDateISO: string
): CashflowDay[] {
  const startDateISO = addDaysISO(endDateISO, -29)
  const byDate = new Map<string, { income: number; expense: number }>()

  for (const t of transactions) {
    if (t.deleted_at !== null) continue
    if (t.type !== 'income' && t.type !== 'expense') continue
    const datePart = t.transaction_date.split('T')[0]
    if (datePart < startDateISO || datePart > endDateISO) continue
    const entry = byDate.get(datePart) ?? { income: 0, expense: 0 }
    if (t.type === 'income') entry.income += t.amount
    else entry.expense += t.amount
    byDate.set(datePart, entry)
  }

  const days: CashflowDay[] = []
  for (let i = 0; i < 30; i++) {
    const date = addDaysISO(startDateISO, i)
    const [, m, d] = date.split('-').map(Number)
    const entry = byDate.get(date)
    days.push({
      date,
      label: `${d} ${MONTHS_ID[m - 1]}`,
      income: entry?.income ?? 0,
      expense: entry?.expense ?? 0,
    })
  }
  return days
}
