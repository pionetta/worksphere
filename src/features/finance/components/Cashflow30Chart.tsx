import { useEffect, useState } from 'react'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts'
import { TrendingUp } from 'lucide-react'
import { formatCurrency } from '@/utils/currency'
import { todayLocalISO } from '@/utils/date'
import { aggregateCashflowLast30Days } from '@/features/finance/services/chartAggregationService'
import type { CashflowDay } from '@/features/finance/services/chartAggregationService'
import * as financeSummaryService from '@/features/finance/services/financeSummaryService'

interface Cashflow30ChartProps {
  userId: string | null
  /** Berubah saat transaksi lokal berubah; memicu muat ulang. */
  refreshSignal?: unknown
}

function ChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean
  payload?: Array<{ name: string; value: number; color: string }>
  label?: string
}) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white/90 dark:bg-gray-800/90 backdrop-blur-sm px-3 py-2 shadow-lg text-xs">
      <p className="font-medium text-gray-700 dark:text-gray-300 mb-1">{label}</p>
      {payload.map(p => (
        <p key={p.name} style={{ color: p.color }}>
          {p.name === 'income' ? 'Pemasukan' : 'Pengeluaran'}: {formatCurrency(p.value)}
        </p>
      ))}
    </div>
  )
}

/**
 * Grafik arus kas 30 hari terakhir (C11): pemasukan vs pengeluaran per hari,
 * tanggal lokal, cakupan transaksi sendiri + dompet bersama yang diterima.
 */
export function Cashflow30Chart({ userId, refreshSignal }: Cashflow30ChartProps) {
  const [data, setData] = useState<CashflowDay[]>([])

  useEffect(() => {
    let cancelled = false
    async function load() {
      if (!userId) {
        setData([])
        return
      }
      try {
        const transactions = await financeSummaryService.getCashflowTransactions(userId)
        if (!cancelled) {
          setData(aggregateCashflowLast30Days(transactions, todayLocalISO()))
        }
      } catch (err) {
        console.error('Gagal memuat grafik arus kas:', err)
        if (!cancelled) setData([])
      }
    }
    load()
    const onSynced = () => load()
    window.addEventListener('worksphere-data-synced', onSynced)
    return () => {
      cancelled = true
      window.removeEventListener('worksphere-data-synced', onSynced)
    }
  }, [userId, refreshSignal])

  const hasData = data.some(d => d.income > 0 || d.expense > 0)
  const totalIncome = data.reduce((sum, d) => sum + d.income, 0)
  const totalExpense = data.reduce((sum, d) => sum + d.expense, 0)

  return (
    <div className="rounded-3xl bg-white/75 dark:bg-slate-900/75 backdrop-blur-xl border border-white/60 dark:border-white/10 shadow-lg shadow-indigo-500/5 p-4 sm:p-5 transition-colors space-y-3">
      <div className="flex items-center justify-between pb-2 border-b border-white/60 dark:border-white/10">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            <TrendingUp className="w-3.5 h-3.5" />
          </div>
          <h3 className="text-xs sm:text-sm font-bold text-[#1E1B4B] dark:text-slate-100">
            Arus Kas 30 Hari Terakhir
          </h3>
        </div>
        {hasData && (
          <div className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">
            <span className="text-emerald-600 dark:text-emerald-400">{formatCurrency(totalIncome)}</span>
            {' / '}
            <span className="text-rose-600 dark:text-rose-400">{formatCurrency(totalExpense)}</span>
          </div>
        )}
      </div>

      {!hasData ? (
        <div className="py-5 px-3 flex flex-col items-center justify-center text-center">
          <h4 className="text-xs sm:text-sm font-extrabold text-gray-800 dark:text-gray-200 mb-1">
            Belum Ada Arus Kas 30 Hari Terakhir
          </h4>
          <p className="text-[11px] text-gray-500 dark:text-gray-400 max-w-xs leading-relaxed">
            Grafik pemasukan dan pengeluaran harian akan muncul saat ada transaksi dalam 30 hari terakhir.
          </p>
        </div>
      ) : (
        <div className="h-48 sm:h-52">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 4, right: 4, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 10 }}
                tickLine={false}
                axisLine={false}
                interval={4}
              />
              <YAxis
                tick={{ fontSize: 10 }}
                tickLine={false}
                axisLine={false}
                tickFormatter={v => {
                  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(0)}jt`
                  if (v >= 1_000) return `${(v / 1_000).toFixed(0)}rb`
                  return String(v)
                }}
              />
              <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(99, 102, 241, 0.08)' }} />
              <Legend
                formatter={(value: string) => (value === 'income' ? 'Pemasukan' : 'Pengeluaran')}
                wrapperStyle={{ fontSize: 11 }}
              />
              <Bar dataKey="income" fill="#22c55e" radius={[3, 3, 0, 0]} />
              <Bar dataKey="expense" fill="#ef4444" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  )
}
