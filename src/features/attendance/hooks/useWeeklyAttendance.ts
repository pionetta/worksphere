import { useState, useEffect, useCallback } from 'react'
import { getHookCache, setHookCache } from '@/lib/hookCache'
import * as attendanceService from '@/features/attendance/services/attendanceService'
import {
  calculateWeeklyRecap,
  getNextWeek,
  getPreviousWeek,
  getToday,
  type WeeklyRecap,
} from '@/features/attendance/services/attendanceStatsService'
import type { Attendance, Member } from '@/types'

export function useWeeklyAttendance(userId: string | null, members: Member[]) {
  const [currentDate, setCurrentDate] = useState<Date>(getToday)
  const cacheKey = `weekly-attendance:${userId}`
  const [attendance, setAttendance] = useState<Attendance[]>(() => getHookCache<Attendance[]>(cacheKey) ?? [])
  const [loading, setLoading] = useState(() => getHookCache(cacheKey) === undefined)

  const refresh = useCallback(async () => {
    if (!userId) return
    if (getHookCache(cacheKey) === undefined) setLoading(true)
    try {
      const recap = calculateWeeklyRecap(members, [], currentDate)
      const data = await attendanceService.getAttendanceForDateRange(
        userId,
        recap.startDate,
        recap.endDate
      )
      setAttendance(data)
      setHookCache(cacheKey, data)
    } finally {
      setLoading(false)
    }
  }, [userId, members, currentDate, cacheKey])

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

  const recap: WeeklyRecap = calculateWeeklyRecap(members, attendance, currentDate)

  const goNext = useCallback(() => {
    setCurrentDate(d => getNextWeek(d))
  }, [])

  const goPrev = useCallback(() => {
    setCurrentDate(d => getPreviousWeek(d))
  }, [])

  const goToday = useCallback(() => {
    setCurrentDate(getToday())
  }, [])

  return {
    currentDate,
    recap,
    attendance,
    loading,
    refresh,
    goNext,
    goPrev,
    goToday,
  }
}
