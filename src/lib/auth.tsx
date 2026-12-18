import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { User, Session, AuthError } from '@supabase/supabase-js'
import { supabase } from './supabase'
import {
  ensureUserProfile,
  getUserProfile,
  DEFAULT_PERMISSIONS,
} from '@/services/userService'
import { seedDemoData } from '@/lib/demoSeed'
import { clearHookCache } from '@/lib/hookCache'
import type { UserRole, UserPermissions } from '@/types'

// ─── Types ────────────────────────────────────────────────────────────────────

interface AuthState {
  user: User | null
  session: Session | null
  loading: boolean
  isAuthenticated: boolean
  role: UserRole
  permissions: UserPermissions
  isActive: boolean
}

export const DEMO_STORAGE_KEY = 'worksphere_local_user'

export const DEMO_USER: User = {
  id: '00000000-0000-4000-8000-000000000001',
  app_metadata: { provider: 'email' },
  user_metadata: { full_name: 'Pengguna Demo', role: 'user' },
  aud: 'authenticated',
  created_at: '2026-08-22T00:00:00.000Z',
  email: 'demo@worksphere.local',
  role: 'authenticated',
  updated_at: '2026-08-22T00:00:00.000Z',
}

/**
 * The demo session lives in localStorage, which anyone can edit.
 * Only accept the fixed demo identity and rebuild it from DEMO_USER
 * so a forged entry can never become another user or an admin
 * (issue #19). Display-name/avatar customizations are kept.
 */
function normalizeDemoUser(parsed: unknown): User | null {
  if (!parsed || typeof parsed !== 'object') return null
  const candidate = parsed as User
  if (candidate.id !== DEMO_USER.id) return null
  const meta = candidate.user_metadata ?? {}
  return {
    ...DEMO_USER,
    user_metadata: {
      ...DEMO_USER.user_metadata,
      ...(typeof meta.full_name === 'string' ? { full_name: meta.full_name } : {}),
      ...(typeof meta.username === 'string' ? { username: meta.username } : {}),
      ...(typeof meta.avatar_url === 'string' ? { avatar_url: meta.avatar_url } : {}),
    },
  }
}

export interface SignUpOptions {
  username?: string
  redirectTo?: string
}

interface AuthContextValue extends AuthState {
  signIn: (email: string, password: string) => Promise<{ error: AuthError | null }>
  signUp: (
    email: string,
    password: string,
    options?: SignUpOptions
  ) => Promise<{ data: any | null; error: AuthError | null }>
  signInWithGoogle: () => Promise<{ error: AuthError | null }>
  resetPassword: (email: string) => Promise<{ error: AuthError | null }>
  updateUserProfile: (data: {
    username?: string
    avatarUrl?: string | null
  }) => Promise<{ data: { user: User | null } | null; error: AuthError | null }>
  updateUserPassword: (newPassword: string) => Promise<{ error: AuthError | null }>
  refreshProfile: () => Promise<void>
  signInDemo: () => Promise<void>
  signOut: () => Promise<void>
}

// ─── Auth Functions (standalone, testable) ─────────────────────────────────────

export async function signIn(
  email: string,
  password: string
): Promise<{ error: AuthError | null }> {
  try {
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    return { error }
  } catch (err: any) {
    return { error: err as AuthError }
  }
}

export async function signInWithGoogle(): Promise<{ error: AuthError | null }> {
  try {
    const redirectUrl =
      typeof window !== 'undefined' && window.location?.origin
        ? `${window.location.origin}/app`
        : undefined

    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: redirectUrl,
      },
    })
    return { error }
  } catch (err: any) {
    return { error: err as AuthError }
  }
}

export async function resetPassword(email: string): Promise<{ error: AuthError | null }> {
  try {
    const redirectUrl =
      typeof window !== 'undefined' && window.location?.origin
        ? `${window.location.origin}/login?reset=true`
        : undefined

    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: redirectUrl,
    })
    return { error }
  } catch (err: any) {
    return { error: err as AuthError }
  }
}

export async function signUp(
  email: string,
  password: string,
  options?: SignUpOptions
): Promise<{ data: any | null; error: AuthError | null }> {
  try {
    const redirectUrl =
      options?.redirectTo ??
      (typeof window !== 'undefined' && window.location?.origin
        ? `${window.location.origin}/app`
        : undefined)

    const signUpParams: {
      email: string
      password: string
      options?: {
        data?: { username?: string; full_name?: string }
        emailRedirectTo?: string
      }
    } = {
      email,
      password,
    }

    signUpParams.options = {
      data: {
        ...(options?.username
          ? { username: options.username.trim(), full_name: options.username.trim() }
          : {}),
      },
      ...(redirectUrl ? { emailRedirectTo: redirectUrl } : {}),
    }

    const { data, error } = await supabase.auth.signUp(signUpParams)
    return { data, error }
  } catch (err: any) {
    return { data: null, error: err as AuthError }
  }
}

export async function updateUserProfile(data: {
  username?: string
  avatarUrl?: string | null
}): Promise<{ data: { user: User | null } | null; error: AuthError | null }> {
  try {
    const isDemo = localStorage.getItem(DEMO_STORAGE_KEY)
    if (isDemo) {
      const parsed = normalizeDemoUser(JSON.parse(isDemo))
      if (!parsed) {
        localStorage.removeItem(DEMO_STORAGE_KEY)
        return { data: null, error: null }
      }
      const updatedUser: User = {
        ...parsed,
        user_metadata: {
          ...parsed.user_metadata,
          ...(data.username !== undefined
            ? { full_name: data.username, username: data.username }
            : {}),
          ...(data.avatarUrl !== undefined ? { avatar_url: data.avatarUrl } : {}),
        },
      }
      localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(updatedUser))
      return { data: { user: updatedUser }, error: null }
    }

    const updatePayload: {
      data: {
        username?: string
        full_name?: string
        avatar_url?: string | null
      }
    } = {
      data: {
        ...(data.username !== undefined
          ? { full_name: data.username, username: data.username }
          : {}),
        ...(data.avatarUrl !== undefined ? { avatar_url: data.avatarUrl } : {}),
      },
    }

    const { data: resData, error } = await supabase.auth.updateUser(updatePayload)
    return { data: resData, error }
  } catch (err: any) {
    return { data: null, error: err as AuthError }
  }
}

export async function updateUserPassword(
  newPassword: string
): Promise<{ error: AuthError | null }> {
  try {
    const isDemo = localStorage.getItem(DEMO_STORAGE_KEY)
    if (isDemo) {
      return { error: null }
    }
    const { error } = await supabase.auth.updateUser({
      password: newPassword,
    })
    return { error }
  } catch (err: any) {
    return { error: err as AuthError }
  }
}

export async function signOut(): Promise<{ error: AuthError | null }> {
  try {
    localStorage.removeItem(DEMO_STORAGE_KEY)
    const { error } = await supabase.auth.signOut()
    // #25: wipe local data/cache/workspace so nothing of this user remains
    // on the device. Cloud data is untouched and re-pulls on next sign-in.
    clearHookCache()
    const { clearLocalUserData } = await import('@/lib/clearLocalData')
    await clearLocalUserData()
    return { error }
  } catch (err: any) {
    return { error: err as AuthError }
  }
}

// ─── Context & Provider ────────────────────────────────────────────────────────

const AuthContext = createContext<AuthContextValue | null>(null)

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
    const currentUser = user || session?.user
    if (currentUser && !localStorage.getItem(DEMO_STORAGE_KEY)) {
      profileChannel = supabase
        .channel(`profile-updates-${currentUser.id}`)
        .on(
          'postgres_changes',
          {
            event: 'UPDATE',
            schema: 'public',
            table: 'profiles',
            filter: `id=eq.${currentUser.id}`,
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
  }, [user?.id])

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

// ─── Hooks ─────────────────────────────────────────────────────────────────────

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth harus digunakan dalam AuthProvider')
  }
  return context
}

export function useIsAdmin(): boolean {
  const { role } = useAuth()
  return role === 'admin'
}

export function usePermissions(): UserPermissions {
  const { permissions, role } = useAuth()
  if (role === 'admin') {
    return { attendance: true, finance: true, todo: true }
  }
  return permissions
}
