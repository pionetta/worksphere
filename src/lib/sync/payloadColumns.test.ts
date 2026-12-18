import { describe, it, expect } from 'vitest'
import { sanitizeSyncPayload } from './payloadColumns'

describe('sanitizeSyncPayload (#20)', () => {
  it('keeps task workspace/assignee covered by the #21 migration, strips local-only fields', () => {
    const clean = sanitizeSyncPayload('task', {
      id: 't1',
      user_id: 'u1',
      workspace_id: 'w1',
      assignee_id: 'a1',
      title: 'Belajar',
      timeframe: 'daily',
      status: 'todo',
      local_only_field: 'x',
    })
    expect(clean).toEqual({
      id: 't1',
      user_id: 'u1',
      workspace_id: 'w1',
      assignee_id: 'a1',
      title: 'Belajar',
      timeframe: 'daily',
      status: 'todo',
    })
  })

  it('keeps wishlist and journal_entry columns from the #21 migration', () => {
    const wishlist = sanitizeSyncPayload('wishlist', {
      id: 'wl1',
      user_id: 'u1',
      title: 'Buku',
      estimated_price: 150000,
      period: 'weekly',
      priority: 'high',
      target_date: null,
      url: null,
      note: null,
      status: 'pending',
      achieved_at: null,
      created_at: '2026-12-18T00:00:00.000Z',
      updated_at: '2026-12-18T00:00:00.000Z',
      local_only_field: 'x',
    })
    expect(wishlist).not.toHaveProperty('local_only_field')
    expect(wishlist).toMatchObject({ id: 'wl1', estimated_price: 150000, status: 'pending' })

    const journal = sanitizeSyncPayload('journal_entry', {
      id: 'j1',
      user_id: 'u1',
      title: 'Refleksi',
      content: 'Isi',
      type: 'note',
      period: 'daily',
      category: 'work',
      icon_tag: 'lightbulb',
      entry_date: '2026-12-18',
      created_at: '2026-12-18T00:00:00.000Z',
      updated_at: '2026-12-18T00:00:00.000Z',
      local_only_field: 'x',
    })
    expect(journal).not.toHaveProperty('local_only_field')
    expect(journal).toMatchObject({ id: 'j1', entry_date: '2026-12-18' })
  })

  it('keeps debt installment fields covered by the Phase 1 migration', () => {
    const clean = sanitizeSyncPayload('debt', {
      id: 'd1',
      user_id: 'u1',
      person_name: 'Budi',
      group_name: 'Keluarga',
      is_installment: true,
      installment_count: 12,
      installment_schedule: [100, 200],
      unknown_local_field: 'x',
    })
    expect(clean).not.toHaveProperty('unknown_local_field')
    expect(clean).toMatchObject({
      group_name: 'Keluarga',
      is_installment: true,
      installment_count: 12,
      installment_schedule: [100, 200],
    })
  })

  it('strips wallet card customization that is local-only', () => {
    const clean = sanitizeSyncPayload('wallet', {
      id: 'w1',
      user_id: 'u1',
      name: 'Utama',
      cardTheme: 'dark',
      chipStyle: 'gold',
    })
    expect(clean).toEqual({ id: 'w1', user_id: 'u1', name: 'Utama' })
  })

  it('drops undefined values and passes null/unknown entities through', () => {
    expect(sanitizeSyncPayload('task', { id: 't1', title: undefined })).toEqual({ id: 't1' })
    expect(sanitizeSyncPayload('task', null)).toBeNull()
    expect(sanitizeSyncPayload('mystery', { a: 1 })).toEqual({ a: 1 })
  })
})
