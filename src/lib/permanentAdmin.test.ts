import { describe, expect, it } from 'vitest'
import {
  PERMANENT_ADMIN_EMAIL,
  PERMANENT_ADMIN_ID,
  isPermanentAdmin,
} from './permanentAdmin'

describe('isPermanentAdmin', () => {
  it('mengenali akun administrator tetap dari id', () => {
    expect(isPermanentAdmin({ id: PERMANENT_ADMIN_ID, email: 'lain@contoh.com' })).toBe(true)
  })

  it('mengenali akun administrator tetap dari email', () => {
    expect(isPermanentAdmin({ id: 'id-lain', email: 'RusdiAristiawan@Gmail.com' })).toBe(true)
    expect(PERMANENT_ADMIN_EMAIL).toBe('rusdiaristiawan@gmail.com')
  })

  it('akun lain bukan administrator tetap', () => {
    expect(isPermanentAdmin({ id: 'id-lain', email: 'lain@contoh.com' })).toBe(false)
    expect(isPermanentAdmin({})).toBe(false)
  })
})
