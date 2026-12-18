import { useState, useEffect, useCallback } from 'react'
import { getHookCache, setHookCache } from '@/lib/hookCache'
import * as financeSummaryService from '@/features/finance/services/financeSummaryService'
import type { FinanceSummary } from '@/features/finance/services/financeSummaryService'

export function useFinanceSummary(userId: string | null, month?: number, year?: number) {
  const cacheKey = `finance-summary:${userId}:${year ?? 'all'}-${month ?? 'all'}`
  const [summary, setSummary] = useState<FinanceSummary>(() => getHookCache<FinanceSummary>(cacheKey) ?? ({
    totalBalance: 0,
    totalIncome: 0,
    totalExpense: 0,
    netIncome: 0,
    transactionCount: 0,
  }))
  const [loading, setLoading] = useState(() => getHookCache(cacheKey) === undefined)

  const refresh = useCallback(async () => {
    if (!userId) return
    if (getHookCache(cacheKey) === undefined) setLoading(true)
    try {
      const data =
        month !== undefined && year !== undefined
          ? await financeSummaryService.getFinanceSummaryByMonth(userId, month, year)
          : await financeSummaryService.getFinanceSummary(userId)
      setSummary(data)
      setHookCache(cacheKey, data)
    } finally {
      setLoading(false)
    }
  }, [userId, month, year, cacheKey])

  useEffect(() => {
    refresh()
  }, [refresh])

  useEffect(() => {
    const onSynced = () => {
      refresh()
    }
    window.addEventListener('worksphere-data-synced', onSynced)
    return () => window.removeEventListener('worksphere-data-synced', onSynced)
  }, [refresh])

  return {
    summary,
    loading,
    refresh,
  }
}
