import { createContext, useContext } from 'react'
import type { User, Session, AuthError } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { clearHookCache } from '@/lib/hookCache'
import { DEMO_USER_ID, isDemoUserId } from '@/lib/demoUser'
import type { UserRole, UserPermissions } from '@/types'

// Logika auth non-komponen (C16): dipisah dari auth.tsx agar berkas
// komponen hanya mengekspor AuthProvider (fast-refresh).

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
  id: DEMO_USER_ID,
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
export function normalizeDemoUser(parsed: unknown): User | null {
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

export interface AuthContextValue extends AuthState {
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

export const AuthContext = createContext<AuthContextValue | null>(null)

/** True bila pengguna yang masuk adalah akun demo tetap (data contoh). */
export function isDemoUser(user: User | null | undefined): boolean {
  return isDemoUserId(user?.id)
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
