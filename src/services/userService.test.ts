import { describe, it, expect, beforeEach, vi } from 'vitest'
import { db } from '@/lib/db'

const { mockMaybeSingle, mockOrder, mockUpsert, mockUpdateSelect, mockUpdate, mockFrom } =
  vi.hoisted(() => {
    const mockMaybeSingle = vi.fn()
    const mockOrder = vi.fn()
    const mockUpsert = vi.fn()
    const mockUpdateSelect = vi.fn()
    const mockUpdate = vi.fn(() => ({
      eq: vi.fn(() => ({ select: mockUpdateSelect })),
    }))
    const mockFrom = vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({ maybeSingle: mockMaybeSingle })),
        order: mockOrder,
      })),
      upsert: mockUpsert,
      update: mockUpdate,
    }))
    return { mockMaybeSingle, mockOrder, mockUpsert, mockUpdateSelect, mockUpdate, mockFrom }
  })

vi.mock('@/lib/supabase', () => ({
  isSupabaseConfigured: true,
  supabase: { from: mockFrom },
}))
import {
  ensureUserProfile,
  getAllUsers,
  getUserProfile,
  updateUserRole,
  updateUserPermissions,
  toggleUserStatus,
} from './userService'
import type { User } from '@supabase/supabase-js'

describe('userService', () => {
  beforeEach(async () => {
    await db.profiles.clear()
    vi.clearAllMocks()
    // Default: no cloud profile row, writes accepted by the server.
    mockMaybeSingle.mockResolvedValue({ data: null, error: null })
    mockOrder.mockResolvedValue({ data: [], error: null })
    mockUpsert.mockResolvedValue({ error: null })
    mockUpdateSelect.mockResolvedValue({ data: [{ id: 'user-2' }], error: null })
  })

  async function seedUser(id = 'user-2') {
    await db.profiles.put({
      id,
      email: `${id}@company.com`,
      display_name: 'Staff 2',
      role: 'user',
      permissions: { attendance: true, finance: true, todo: true },
      is_active: true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
  }

  it('never grants admin from email or user_metadata (issue #19)', async () => {
    const mockAdminUser: User = {
      id: 'admin-1',
      email: 'rusdiaristiawan@gmail.com',
      app_metadata: {},
      user_metadata: { full_name: 'Rusdi Aristiawan', role: 'admin' },
      aud: 'authenticated',
      created_at: new Date().toISOString(),
    }

    const profile = await ensureUserProfile(mockAdminUser)
    expect(profile.id).toBe('admin-1')
    expect(profile.role).toBe('user')
    expect(profile.is_active).toBe(true)
  })

  it('downgrades a forged admin role in the local cache', async () => {
    await db.profiles.put({
      id: 'forged-1',
      email: 'forged@example.com',
      display_name: 'Forged',
      role: 'admin',
      permissions: { attendance: true, finance: true, todo: true },
      is_active: true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    const mockUser: User = {
      id: 'forged-1',
      email: 'forged@example.com',
      app_metadata: {},
      user_metadata: { full_name: 'Forged', role: 'admin' },
      aud: 'authenticated',
      created_at: new Date().toISOString(),
    }

    const profile = await ensureUserProfile(mockUser)
    expect(profile.role).toBe('user')
  })

  it('should create regular user profile with default permissions', async () => {
    const mockUser: User = {
      id: 'user-1',
      email: 'staff@company.com',
      app_metadata: {},
      user_metadata: { full_name: 'Staff User' },
      aud: 'authenticated',
      created_at: new Date().toISOString(),
    }

    const profile = await ensureUserProfile(mockUser)
    expect(profile.id).toBe('user-1')
    expect(profile.role).toBe('user')
    expect(profile.permissions).toEqual({
      attendance: true,
      finance: true,
      todo: true,
    })
  })

  it('should update user role and permissions', async () => {
    const mockUser: User = {
      id: 'user-2',
      email: 'staff2@company.com',
      app_metadata: {},
      user_metadata: { full_name: 'Staff 2' },
      aud: 'authenticated',
      created_at: new Date().toISOString(),
    }
    await ensureUserProfile(mockUser)

    // Update permissions (e.g. disable finance)
    const updatedPerms = await updateUserPermissions('user-2', { finance: false })
    expect(updatedPerms.permissions.finance).toBe(false)
    expect(updatedPerms.permissions.attendance).toBe(true)

    // Update role to admin
    const updatedRole = await updateUserRole('user-2', 'admin')
    expect(updatedRole.role).toBe('admin')
    expect(updatedRole.permissions.finance).toBe(true) // Admin gets all permissions restored

    // Toggle active status
    const suspended = await toggleUserStatus('user-2', false)
    expect(suspended.is_active).toBe(false)

    const all = await getAllUsers()
    expect(all.length).toBe(1)
    expect(all[0].id).toBe('user-2')

    const fetched = await getUserProfile('user-2')
    expect(fetched?.is_active).toBe(false)
  })

  // Bug #3: a server rejection must fail the operation and leave local
  // state untouched, never resolve as a false success.
  it('fails and keeps local state when the server rejects a role change', async () => {
    await seedUser()
    mockUpdateSelect.mockResolvedValue({
      data: null,
      error: { message: 'new row violates row-level security policy' },
    })

    await expect(updateUserRole('user-2', 'admin')).rejects.toThrow(/Server menolak perubahan/)
    expect((await db.profiles.get('user-2'))?.role).toBe('user')
  })

  it('fails when RLS silently filters the update to zero rows', async () => {
    await seedUser()
    mockUpdateSelect.mockResolvedValue({ data: [], error: null })

    await expect(updateUserPermissions('user-2', { finance: false })).rejects.toThrow(
      /Server tidak menerapkan perubahan/
    )
    expect((await db.profiles.get('user-2'))?.permissions.finance).toBe(true)
  })

  it('fails without touching local state while offline', async () => {
    await seedUser()
    const onLine = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    try {
      await expect(toggleUserStatus('user-2', false)).rejects.toThrow(/Tidak ada koneksi internet/)
    } finally {
      onLine.mockRestore()
    }
    expect((await db.profiles.get('user-2'))?.is_active).toBe(true)
    expect(mockUpdate).not.toHaveBeenCalled()
  })

  it('writes local state only after the server confirms', async () => {
    await seedUser()
    const updated = await updateUserRole('user-2', 'admin')
    expect(updated.role).toBe('admin')
    expect((await db.profiles.get('user-2'))?.role).toBe('admin')
    expect(mockUpdate).toHaveBeenCalledWith(expect.objectContaining({ role: 'admin' }))
  })

  it('logs instead of swallowing a rejected own-profile upsert', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    mockUpsert.mockResolvedValue({ error: { message: 'permission denied' } })
    const mockUser: User = {
      id: 'user-9',
      email: 'staff9@company.com',
      app_metadata: {},
      user_metadata: { full_name: 'Staff 9' },
      aud: 'authenticated',
      created_at: new Date().toISOString(),
    }

    const profile = await ensureUserProfile(mockUser)
    expect(profile.role).toBe('user')
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('belum tersimpan di server'),
      'permission denied'
    )
    warn.mockRestore()
  })
})
