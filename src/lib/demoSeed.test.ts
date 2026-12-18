import { describe, it, expect, beforeEach } from 'vitest'
import { db } from '@/lib/db'
import { seedDemoData, DEMO_USER_ID, DEMO_SEED_FLAG_KEY } from '@/lib/demoSeed'

beforeEach(async () => {
  await Promise.all([
    db.wallets.clear(),
    db.categories.clear(),
    db.transactions.clear(),
    db.savings_goals.clear(),
    db.tasks.clear(),
    db.members.clear(),
    db.attendance.clear(),
    db.sync_queue.clear(),
  ])
  localStorage.removeItem(DEMO_SEED_FLAG_KEY)
})

describe('seedDemoData (#5)', () => {
  it('mengisi data contoh lengkap untuk pengguna demo tanpa antrean sync', async () => {
    expect(await seedDemoData(DEMO_USER_ID)).toBe(true)

    expect(await db.wallets.where('user_id').equals(DEMO_USER_ID).count()).toBe(2)
    expect(await db.categories.where('user_id').equals(DEMO_USER_ID).count()).toBeGreaterThan(0)
    expect(await db.transactions.where('user_id').equals(DEMO_USER_ID).count()).toBeGreaterThan(0)
    expect(await db.tasks.where('user_id').equals(DEMO_USER_ID).count()).toBeGreaterThan(0)
    expect(await db.members.where('user_id').equals(DEMO_USER_ID).count()).toBe(4)
    expect(await db.attendance.where('user_id').equals(DEMO_USER_ID).count()).toBe(8)
    // Data contoh tidak pernah disinkronkan ke cloud.
    expect(await db.sync_queue.count()).toBe(0)
  })

  it('idempotent: panggilan kedua tidak menduplikat', async () => {
    await seedDemoData(DEMO_USER_ID)
    expect(await seedDemoData(DEMO_USER_ID)).toBe(false)
    expect(await db.wallets.count()).toBe(2)
    expect(await db.members.count()).toBe(4)
  })

  it('tidak menyentuh pengguna non-demo', async () => {
    expect(await seedDemoData('pengguna-asli-123')).toBe(false)
    expect(await db.wallets.count()).toBe(0)
    expect(await db.tasks.count()).toBe(0)
  })

  it('tidak menimpa data demo yang sudah ada', async () => {
    const now = new Date().toISOString()
    await db.wallets.add({
      id: crypto.randomUUID(),
      user_id: DEMO_USER_ID,
      name: 'Dompet Buatan Pengguna',
      type: 'cash',
      initial_balance: 123000,
      note: null,
      is_active: true,
      created_at: now,
      updated_at: now,
    })
    expect(await seedDemoData(DEMO_USER_ID)).toBe(false)
    expect(await db.wallets.count()).toBe(1)
    expect(await db.tasks.count()).toBe(0)
  })
})
