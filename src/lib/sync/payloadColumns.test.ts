import { describe, it, expect } from 'vitest'
import { sanitizeSyncPayload } from './payloadColumns'

describe('sanitizeSyncPayload (#20)', () => {
  it('strips local-only task fields that production does not have', () => {
    const clean = sanitizeSyncPayload('task', {
      id: 't1',
      user_id: 'u1',
      workspace_id: 'w1',
      assignee_id: 'a1',
      title: 'Belajar',
      timeframe: 'daily',
      status: 'todo',
    })
    expect(clean).toEqual({
      id: 't1',
      user_id: 'u1',
      title: 'Belajar',
      timeframe: 'daily',
      status: 'todo',
    })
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
