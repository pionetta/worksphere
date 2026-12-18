import { useState, useEffect, useCallback } from 'react'
import { getHookCache, setHookCache } from '@/lib/hookCache'
import * as memberService from '@/features/attendance/services/memberService'
import type { Member } from '@/types'

export function useMembers(userId: string | null) {
  const cacheKey = `members:${userId}`
  const [members, setMembers] = useState<Member[]>(() => getHookCache<Member[]>(cacheKey) ?? [])
  const [loading, setLoading] = useState(() => getHookCache(cacheKey) === undefined)

  const refresh = useCallback(
    async (silent = false) => {
      if (!userId) return
      if (!silent && getHookCache(cacheKey) === undefined) {
        setLoading(true)
      }
      try {
        const data = await memberService.getAllMembers(userId)
        setMembers(data)
        setHookCache(cacheKey, data)
      } finally {
        setLoading(false)
      }
    },
    [userId, cacheKey]
  )

  useEffect(() => {
    refresh(false)

    const handleSync = (e: Event) => {
      const detail = (e as CustomEvent).detail
      if (!detail || !detail.table || detail.table === 'members' || detail.type === 'full-pull') {
        refresh(true)
      }
    }
    window.addEventListener('worksphere-data-synced', handleSync)
    return () => window.removeEventListener('worksphere-data-synced', handleSync)
  }, [refresh])

  const addMember = useCallback(
    async (name: string, note: string | null) => {
      if (!userId) return
      await memberService.addMember(userId, name, note)
      await refresh()
    },
    [userId, refresh]
  )

  const editMember = useCallback(
    async (id: string, data: Partial<Pick<Member, 'name' | 'note' | 'is_active'>>) => {
      await memberService.editMember(id, data)
      await refresh()
    },
    [refresh]
  )

  const deactivateMember = useCallback(
    async (id: string) => {
      await memberService.deactivateMember(id)
      await refresh()
    },
    [refresh]
  )

  const activateMember = useCallback(
    async (id: string) => {
      await memberService.activateMember(id)
      await refresh()
    },
    [refresh]
  )

  return {
    members,
    loading,
    refresh,
    addMember,
    editMember,
    deactivateMember,
    activateMember,
  }
}
