import { useState, useEffect, useCallback } from 'react'
import { getHookCache, setHookCache } from '@/lib/hookCache'
import * as attendanceService from '@/features/attendance/services/attendanceService'
import type { Attendance, AttendanceStatus } from '@/types'
import { toISODate } from '@/utils/date'

export function useAttendance(userId: string | null, date: Date) {
  const dateStr0 = toISODate(date)
  const cacheKey = `attendance:${userId}:${dateStr0}`
  const [attendance, setAttendance] = useState<Attendance[]>(() => getHookCache<Attendance[]>(cacheKey) ?? [])
  const [loading, setLoading] = useState(() => getHookCache(cacheKey) === undefined)

  const dateStr = toISODate(date)

  const refresh = useCallback(
    async (silent = false) => {
      if (!userId) return
      if (!silent && getHookCache(cacheKey) === undefined) {
        setLoading(true)
      }
      try {
        const data = await attendanceService.getAttendanceForDate(userId, dateStr)
        setAttendance(data)
        setHookCache(cacheKey, data)
      } finally {
        setLoading(false)
      }
    },
    [userId, dateStr, cacheKey]
  )

  useEffect(() => {
    refresh(false)

    const handleSync = (e: Event) => {
      const detail = (e as CustomEvent).detail
      if (!detail || !detail.table || detail.table === 'attendance' || detail.type === 'full-pull') {
        refresh(true)
      }
    }
    window.addEventListener('worksphere-data-synced', handleSync)
    return () => window.removeEventListener('worksphere-data-synced', handleSync)
  }, [refresh])

  const saveAttendance = useCallback(
    async (memberId: string, status: AttendanceStatus, note?: string) => {
      if (!userId) return
      await attendanceService.saveAttendance(userId, memberId, dateStr, status, note)
      await refresh()
    },
    [userId, dateStr, refresh]
  )

  const saveBulk = useCallback(
    async (entries: Array<{ memberId: string; status: AttendanceStatus; note?: string }>) => {
      if (!userId) return
      await attendanceService.saveBulkAttendance(userId, dateStr, entries)
      await refresh()
    },
    [userId, dateStr, refresh]
  )

  return {
    attendance,
    loading,
    refresh,
    saveAttendance,
    saveBulk,
  }
}
