import { useEffect, useState, type ReactNode } from 'react'
import type { User, Session } from '@supabase/supabase-js'
import { supabase } from './supabase'
import {
  ensureUserProfile,
  getUserProfile,
  DEFAULT_PERMISSIONS,
} from '@/services/userService'
import { seedDemoData } from '@/lib/demoSeed'
import { clearHookCache } from '@/lib/hookCache'
import type { UserRole, UserPermissions } from '@/types'
import {
  AuthContext,
  DEMO_STORAGE_KEY,
  DEMO_USER,
  normalizeDemoUser,
  signIn,
  signUp,
  signInWithGoogle,
  resetPassword,
  updateUserProfile,
  updateUserPassword,
  type AuthContextValue,
} from './authCore'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => {
    const localUserJson = localStorage.getItem(DEMO_STORAGE_KEY)
    if (localUserJson) {
      try {
        const demoUser = normalizeDemoUser(JSON.parse(localUserJson))
        if (demoUser) return demoUser
        localStorage.removeItem(DEMO_STORAGE_KEY)
      } catch {
        localStorage.removeItem(DEMO_STORAGE_KEY)
      }
    }
    return null
  })
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [role, setRole] = useState<UserRole>('user')
  const [permissions, setPermissions] = useState<UserPermissions>(DEFAULT_PERMISSIONS)
  const [isActive, setIsActive] = useState(true)

  const syncProfile = async (currentUser: User | null) => {
    if (!currentUser) {
      setRole('user')
      setPermissions(DEFAULT_PERMISSIONS)
      setIsActive(true)
      return
    }

    try {
      const profile = await ensureUserProfile(currentUser)
      setRole(profile.role)
      setPermissions(profile.permissions)
      setIsActive(profile.is_active)
    } catch {
      // No confirmed cloud profile: never grant admin client-side.
      setRole('user')
      setPermissions(DEFAULT_PERMISSIONS)
      setIsActive(true)
    }
  }

  const refreshProfile = async () => {
    if (!user) return
    const profile = await getUserProfile(user.id)
    if (profile) {
      setRole(profile.role)
      setPermissions(profile.permissions)
      setIsActive(profile.is_active)
    }
  }

  const currentUserId = user?.id ?? session?.user?.id

  useEffect(() => {
    const localUserJson = localStorage.getItem(DEMO_STORAGE_KEY)
    if (localUserJson) {
      try {
        const parsed = normalizeDemoUser(JSON.parse(localUserJson))
        if (parsed) {
          setUser(parsed)
          // #5: sesi demo lama yang masih kosong ikut mendapat data contoh.
          seedDemoData(parsed.id).catch(() => {})
          syncProfile(parsed).finally(() => setLoading(false))
          return
        }
        localStorage.removeItem(DEMO_STORAGE_KEY)
      } catch {
        localStorage.removeItem(DEMO_STORAGE_KEY)
      }
    }

    // Get initial session
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!localStorage.getItem(DEMO_STORAGE_KEY)) {
        setSession(session)
        setUser(session?.user ?? null)
        syncProfile(session?.user ?? null).finally(() => setLoading(false))
      } else {
        setLoading(false)
      }
    })

    // Listen for auth changes
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!localStorage.getItem(DEMO_STORAGE_KEY)) {
        setSession(session)
        setUser(session?.user ?? null)
        syncProfile(session?.user ?? null).finally(() => setLoading(false))
      }
    })

    // Listen for realtime profile & permission updates
    let profileChannel: ReturnType<typeof supabase.channel> | null = null
    if (currentUserId && !localStorage.getItem(DEMO_STORAGE_KEY)) {
      profileChannel = supabase
        .channel(`profile-updates-${currentUserId}`)
        .on(
          'postgres_changes',
          {
            event: 'UPDATE',
            schema: 'public',
            table: 'profiles',
            filter: `id=eq.${currentUserId}`,
          },
          payload => {
            if (payload.new) {
              const item = payload.new as any
              const nextRole: UserRole = item.role === 'admin' ? 'admin' : 'user'
              setRole(nextRole)
              setPermissions(
                nextRole === 'admin'
                  ? { attendance: true, finance: true, todo: true }
                  : item.permissions || DEFAULT_PERMISSIONS
              )
              setIsActive(item.is_active !== false)
            }
          }
        )
        .subscribe()
    }

    return () => {
      subscription.unsubscribe()
      if (profileChannel) {
        supabase.removeChannel(profileChannel)
      }
    }
  }, [currentUserId])

  const handleUpdateProfile = async (data: { username?: string; avatarUrl?: string | null }) => {
    const res = await updateUserProfile(data)
    if (!res.error && res.data?.user) {
      setUser(res.data.user)
      await syncProfile(res.data.user)
    }
    return res
  }

  const handleUpdatePassword = async (newPassword: string) => {
    return await updateUserPassword(newPassword)
  }

  const signInDemo = async () => {
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(DEMO_USER))
    setUser(DEMO_USER)
    setSession(null)
    // #5: isi data contoh (lokal saja, tanpa sync ke cloud) sebelum masuk.
    await seedDemoData(DEMO_USER.id).catch(() => {})
    await syncProfile(DEMO_USER)
  }

  const handleSignOut = async () => {
    localStorage.removeItem(DEMO_STORAGE_KEY)
    setUser(null)
    setSession(null)
    setRole('user')
    setPermissions(DEFAULT_PERMISSIONS)
    setIsActive(true)
    await supabase.auth.signOut()
    // #25: see standalone signOut above.
    clearHookCache()
    const { clearLocalUserData } = await import('@/lib/clearLocalData')
    await clearLocalUserData()
  }

  const value: AuthContextValue = {
    user,
    session,
    loading,
    isAuthenticated: !!user,
    role,
    permissions,
    isActive,
    signIn,
    signUp,
    signInWithGoogle,
    resetPassword,
    updateUserProfile: handleUpdateProfile,
    updateUserPassword: handleUpdatePassword,
    refreshProfile,
    signInDemo,
    signOut: handleSignOut,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

