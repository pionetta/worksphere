import { db } from '@/lib/db'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import type { Profile, UserRole, UserPermissions } from '@/types'
import type { User } from '@supabase/supabase-js'

export const DEFAULT_PERMISSIONS: UserPermissions = {
  attendance: true,
  finance: true,
  todo: true,
}

/**
 * Role comes only from the profiles table (protected by RLS).
 * Never derive it from email, user_metadata, or local storage:
 * all of those are client-controlled and forgeable (issue #19).
 */
function sanitizeRole(value: unknown): UserRole {
  return value === 'admin' ? 'admin' : 'user'
}

function isOnline(): boolean {
  return typeof navigator === 'undefined' || navigator.onLine
}

/**
 * Writes an admin profile change to the server FIRST and throws a clear
 * Indonesian error when the server does not apply it.
 *
 * Supabase does not throw for RLS rejections: it resolves with an `error`
 * object, or — when the update policy filters the row out entirely — with
 * no error and zero affected rows. Both cases must fail loudly here.
 * Callers write Dexie only after this resolves, so local state can never
 * silently diverge from the server (false-success toast, bug #3).
 *
 * When Supabase is not configured the app runs local-only by design, so
 * the local write is the only write and is allowed to proceed.
 */
async function updateProfileOnServer(
  userId: string,
  patch: Record<string, unknown>,
  actionLabel: string
): Promise<void> {
  if (!isSupabaseConfigured) return

  if (!isOnline()) {
    throw new Error(
      `Tidak ada koneksi internet. ${actionLabel} belum tersimpan di server; coba lagi saat online.`
    )
  }

  const { data, error } = await (supabase.from('profiles') as any)
    .update(patch)
    .eq('id', userId)
    .select('id')

  if (error) {
    throw new Error(`Server menolak perubahan: ${actionLabel.toLowerCase()} tidak tersimpan.`)
  }
  if (!data || data.length === 0) {
    throw new Error(
      `Server tidak menerapkan perubahan: ${actionLabel.toLowerCase()} tidak tersimpan. ` +
        'Anda mungkin tidak lagi memiliki hak admin atau sesi Anda telah berakhir; masuk kembali lalu coba lagi.'
    )
  }
}

/**
 * Best-effort creation of the signed-in user's own profile row.
 * Unlike admin edits this must not block sign-in when it fails (the app
 * stays usable local-first), but the failure is no longer swallowed
 * silently: the error object is checked and logged, and because
 * ensureUserProfile retries whenever the cloud row is proven missing,
 * a transient failure heals on a later sign-in instead of diverging
 * forever.
 */
async function upsertOwnProfile(profile: Profile): Promise<void> {
  if (!isSupabaseConfigured || !isOnline()) return
  try {
    const { error } = await (supabase.from('profiles') as any).upsert({
      id: profile.id,
      email: profile.email,
      display_name: profile.display_name,
      // A self-created row always starts as plain user (RLS + guard
      // trigger enforce this server-side too).
      role: 'user',
      permissions: profile.permissions,
      is_active: profile.is_active,
      created_at: profile.created_at,
      updated_at: profile.updated_at,
    })
    if (error) {
      console.warn(
        'Profil belum tersimpan di server, akan dicoba lagi saat masuk berikutnya:',
        error.message
      )
    }
  } catch (err) {
    console.warn('Profil belum tersimpan di server, akan dicoba lagi saat masuk berikutnya:', err)
  }
}

/**
 * Ensures user profile exists in Dexie (and Supabase if online).
 * New profiles always start as 'user'; only an existing admin can
 * promote an account, enforced server-side by RLS + guard trigger.
 */
export async function ensureUserProfile(user: User): Promise<Profile> {
  const defaultRole: UserRole = 'user'
  const displayName =
    user.user_metadata?.full_name ||
    user.user_metadata?.username ||
    user.email?.split('@')[0] ||
    'User'

  // True only when the cloud lookup succeeded and proved no profile row
  // exists yet; only then is it safe to (re)create the row from local data.
  let cloudProfileMissing = false

  // 1. If online, ALWAYS fetch the latest permissions and role from Supabase first
  if (isSupabaseConfigured && isOnline()) {
    try {
      const { data: cloudProfile, error } = await (supabase.from('profiles') as any)
        .select('*')
        .eq('id', user.id)
        .maybeSingle()

      if (!error && cloudProfile) {
        const syncedRole = sanitizeRole(cloudProfile.role)
        const syncedPermissions =
          syncedRole === 'admin'
            ? { attendance: true, finance: true, todo: true }
            : cloudProfile.permissions || { ...DEFAULT_PERMISSIONS }

        const syncedProfile: Profile = {
          id: user.id,
          email: cloudProfile.email || user.email || '',
          display_name: cloudProfile.display_name || displayName,
          role: syncedRole,
          permissions: syncedPermissions,
          is_active: cloudProfile.is_active !== false,
          created_at: cloudProfile.created_at || user.created_at || new Date().toISOString(),
          updated_at: cloudProfile.updated_at || new Date().toISOString(),
        }

        await db.profiles.put(syncedProfile)
        return syncedProfile
      }

      if (!error && !cloudProfile) {
        cloudProfileMissing = true
      }
    } catch (err) {
      console.warn('Could not fetch cloud profile, falling back to local:', err)
    }
  }

  // 2. Fall back to local Dexie cache
  const existing = await db.profiles.get(user.id)
  if (existing) {
    // The local cache is client-writable, so it must never grant
    // admin on its own. Without a cloud profile confirming the
    // role, fall back to plain user (issue #19).
    const localProfile: Profile =
      existing.role !== 'user' ? { ...existing, role: 'user' } : existing
    if (localProfile !== existing) {
      await db.profiles.put(localProfile)
    }
    // The server has no row for this user (e.g. an earlier upsert was
    // rejected): retry creating it instead of diverging forever.
    if (cloudProfileMissing) {
      await upsertOwnProfile(localProfile)
    }
    return localProfile
  }

  // 3. Create fresh profile
  const newProfile: Profile = {
    id: user.id,
    email: user.email || '',
    display_name: displayName,
    role: defaultRole,
    permissions: { ...DEFAULT_PERMISSIONS },
    is_active: true,
    created_at: user.created_at || new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }

  await db.profiles.put(newProfile)
  await upsertOwnProfile(newProfile)

  return newProfile
}

/**
 * Get all registered user profiles (For Admin view)
 */
export async function getAllUsers(): Promise<Profile[]> {
  try {
    // First try fetching from Supabase if online
    if (isSupabaseConfigured && typeof navigator !== 'undefined' && navigator.onLine) {
      const { data, error } = await (supabase.from('profiles') as any)
        .select('*')
        .order('created_at', { ascending: false })

      if (error) {
        console.warn('Supabase profiles fetch warning:', error.message)
      } else if (data && data.length > 0) {
        // Cache to Dexie
        for (const item of data) {
          const itemRole = sanitizeRole(item.role)
          await db.profiles.put({
            id: item.id,
            email: item.email || '',
            display_name: item.display_name || item.email?.split('@')[0] || 'User',
            role: itemRole,
            permissions:
              itemRole === 'admin'
                ? { attendance: true, finance: true, todo: true }
                : item.permissions || { ...DEFAULT_PERMISSIONS },
            is_active: item.is_active !== false,
            created_at: item.created_at || new Date().toISOString(),
            updated_at: item.updated_at || new Date().toISOString(),
          })
        }
      }
    }
  } catch (err: any) {
    console.error('Failed to fetch profiles from cloud:', err?.message)
  }

  return await db.profiles.toArray()
}

/**
 * Get profile for a specific user
 */
export async function getUserProfile(userId: string): Promise<Profile | null> {
  const profile = await db.profiles.get(userId)
  return profile || null
}

/**
 * Update user role (admin / user)
 */
export async function updateUserRole(userId: string, role: UserRole): Promise<Profile> {
  const existing = await db.profiles.get(userId)
  if (!existing) {
    throw new Error('Profil pengguna tidak ditemukan.')
  }

  const updated: Profile = {
    ...existing,
    role,
    // Admins automatically get all permissions
    permissions:
      role === 'admin' ? { attendance: true, finance: true, todo: true } : existing.permissions,
    updated_at: new Date().toISOString(),
  }

  // Server first: local state changes only once the server has
  // confirmed the write, so a rejection can never look like success.
  await updateProfileOnServer(
    userId,
    {
      role: updated.role,
      permissions: updated.permissions,
      updated_at: updated.updated_at,
    },
    'Perubahan role pengguna'
  )
  await db.profiles.put(updated)

  return updated
}

/**
 * Update modular feature permissions for a user
 */
export async function updateUserPermissions(
  userId: string,
  permissions: Partial<UserPermissions>
): Promise<Profile> {
  const existing = await db.profiles.get(userId)
  if (!existing) {
    throw new Error('Profil pengguna tidak ditemukan.')
  }

  const newPermissions: UserPermissions = {
    ...existing.permissions,
    ...permissions,
  }

  const updated: Profile = {
    ...existing,
    permissions: newPermissions,
    updated_at: new Date().toISOString(),
  }

  await updateProfileOnServer(
    userId,
    {
      permissions: updated.permissions,
      updated_at: updated.updated_at,
    },
    'Perubahan hak akses pengguna'
  )
  await db.profiles.put(updated)

  return updated
}

/**
 * Activate or suspend a user account
 */
export async function toggleUserStatus(userId: string, isActive: boolean): Promise<Profile> {
  const existing = await db.profiles.get(userId)
  if (!existing) {
    throw new Error('Profil pengguna tidak ditemukan.')
  }

  const updated: Profile = {
    ...existing,
    is_active: isActive,
    updated_at: new Date().toISOString(),
  }

  await updateProfileOnServer(
    userId,
    {
      is_active: updated.is_active,
      updated_at: updated.updated_at,
    },
    'Perubahan status akun pengguna'
  )
  await db.profiles.put(updated)

  return updated
}
