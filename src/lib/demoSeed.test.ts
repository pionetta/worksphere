import { describe, it, expect, beforeEach } from 'vitest'
import { db } from '@/lib/db'
import { seedDemoData, DEMO_USER_ID, DEMO_SEED_FLAG_KEY, DEMO_SEED_VERSION } from '@/lib/demoSeed'
import { todayLocalISO } from '@/utils/date'

beforeEach(async () => {
  await Promise.all([
    db.wallets.clear(),
    db.categories.clear(),
    db.transactions.clear(),
    db.savings_goals.clear(),
    db.budgets.clear(),
    db.debts.clear(),
    db.recurring_transactions.clear(),
    db.transaction_templates.clear(),
    db.tasks.clear(),
    db.subtasks.clear(),
    db.habits.clear(),
    db.habit_logs.clear(),
    db.journal_entries.clear(),
    db.wishlists.clear(),
    db.members.clear(),
    db.attendance.clear(),
    db.sync_queue.clear(),
  ])
  localStorage.removeItem(DEMO_SEED_FLAG_KEY)
})

describe('seedDemoData (#5, #6)', () => {
  it('mengisi data contoh lengkap di tiap modul tanpa antrean sync', async () => {
    expect(await seedDemoData(DEMO_USER_ID)).toBe(true)

    const byUser = <T extends { user_id: string }>(rows: T[]) =>
      rows.filter(r => r.user_id === DEMO_USER_ID)
    expect(byUser(await db.wallets.toArray())).toHaveLength(2)
    expect(byUser(await db.categories.toArray())).toHaveLength(6)
    expect(byUser(await db.transactions.toArray())).toHaveLength(10)
    expect(byUser(await db.savings_goals.toArray())).toHaveLength(1)
    expect(byUser(await db.budgets.toArray())).toHaveLength(5)
    expect(byUser(await db.debts.toArray())).toHaveLength(1)
    expect(byUser(await db.recurring_transactions.toArray())).toHaveLength(2)
    expect(byUser(await db.transaction_templates.toArray())).toHaveLength(2)
    expect(byUser(await db.tasks.toArray())).toHaveLength(5)
    expect(byUser(await db.subtasks.toArray())).toHaveLength(2)
    expect(byUser(await db.habits.toArray())).toHaveLength(2)
    expect(byUser(await db.habit_logs.toArray())).toHaveLength(5)
    expect(byUser(await db.journal_entries.toArray())).toHaveLength(2)
    expect(byUser(await db.wishlists.toArray())).toHaveLength(2)
    expect(byUser(await db.members.toArray())).toHaveLength(4)
    expect(byUser(await db.attendance.toArray())).toHaveLength(12)
    // Data contoh tidak pernah disinkronkan ke cloud.
    expect(await db.sync_queue.count()).toBe(0)
    expect(localStorage.getItem(DEMO_SEED_FLAG_KEY)).toBe(DEMO_SEED_VERSION)
  })

  it('saldo dompet dan progres tabungan selaras dengan transaksi contoh', async () => {
    await seedDemoData(DEMO_USER_ID)
    const wallets = await db.wallets.where('user_id').equals(DEMO_USER_ID).toArray()
    const transactions = await db.transactions.where('user_id').equals(DEMO_USER_ID).toArray()

    const balanceOf = (walletId: string, initial: number) =>
      transactions
        .filter(t => t.wallet_id === walletId)
        .reduce((sum, t) => {
          if (t.type === 'income' || t.type === 'transfer_in') return sum + t.amount
          if (t.type === 'expense' || t.type === 'transfer_out') return sum - t.amount
          return sum
        }, initial)

    const utama = wallets.find(w => w.name.includes('Dompet Utama'))!
    const ewallet = wallets.find(w => w.name.includes('E-Wallet'))!
    expect(balanceOf(utama.id, utama.initial_balance)).toBe(3_035_000)
    expect(balanceOf(ewallet.id, ewallet.initial_balance)).toBe(285_000)

    const goal = (await db.savings_goals.where('user_id').equals(DEMO_USER_ID).toArray())[0]
    const deposits = transactions
      .filter(t => t.type === 'transfer_out' && t.note?.includes(goal.name))
      .reduce((sum, t) => sum + t.amount, 0)
    expect(deposits).toBe(goal.current_amount)
    expect(goal.current_amount).toBeGreaterThan(0)
    expect(goal.current_amount).toBeLessThan(goal.target_amount)
  })

  it('nama contoh wajar, tanpa nama QA, dan tanggal relatif terhadap hari ini', async () => {
    await seedDemoData(DEMO_USER_ID)
    const members = await db.members.where('user_id').equals(DEMO_USER_ID).toArray()
    const goals = await db.savings_goals.where('user_id').equals(DEMO_USER_ID).toArray()
    const wallets = await db.wallets.where('user_id').equals(DEMO_USER_ID).toArray()
    const names = [...members, ...goals, ...wallets].map(r => r.name).join(' ')
    expect(names).not.toMatch(/uji coba|qa/i)

    const today = todayLocalISO()
    const tasks = await db.tasks.where('user_id').equals(DEMO_USER_ID).toArray()
    expect(tasks.some(t => t.due_date?.startsWith(today))).toBe(true)
    expect(new Set(tasks.map(t => t.status))).toEqual(new Set(['in_progress', 'todo', 'completed']))

    const attendance = await db.attendance.where('user_id').equals(DEMO_USER_ID).toArray()
    expect(attendance.filter(a => a.attendance_date === today)).toHaveLength(4)

    const budgets = await db.budgets.where('user_id').equals(DEMO_USER_ID).toArray()
    const now = new Date()
    expect(budgets.every(b => b.month === now.getMonth() + 1 && b.year === now.getFullYear())).toBe(
      true
    )

    const recurring = await db.recurring_transactions
      .where('user_id')
      .equals(DEMO_USER_ID)
      .toArray()
    expect(recurring.every(r => r.next_due_date > today)).toBe(true)
  })

  it('idempotent: panggilan kedua tidak menduplikat', async () => {
    await seedDemoData(DEMO_USER_ID)
    expect(await seedDemoData(DEMO_USER_ID)).toBe(false)
    expect(await db.wallets.count()).toBe(2)
    expect(await db.members.count()).toBe(4)
    expect(await db.transactions.count()).toBe(10)
    expect(await db.tasks.count()).toBe(5)
  })

  it('tidak menyentuh pengguna non-demo', async () => {
    expect(await seedDemoData('pengguna-asli-123')).toBe(false)
    expect(await db.wallets.count()).toBe(0)
    expect(await db.tasks.count()).toBe(0)
  })

  it('memperbaiki demo lama/sebagian tanpa menghapus data buatan pengguna', async () => {
    const now = new Date().toISOString()
    // Keadaan demo lama dari uji langsung: satu dompet Rp0, satu target
    // tabungan kecil, satu anggota buatan tangan, tanpa tugas/transaksi.
    await db.wallets.add({
      id: crypto.randomUUID(),
      user_id: DEMO_USER_ID,
      name: 'Dompet Utama',
      type: 'cash',
      initial_balance: 0,
      note: null,
      is_active: true,
      created_at: now,
      updated_at: now,
    })
    await db.members.add({
      id: crypto.randomUUID(),
      user_id: DEMO_USER_ID,
      name: 'Anggota Buatan Pengguna',
      note: null,
      is_active: true,
      created_at: now,
      updated_at: now,
    })

    expect(await seedDemoData(DEMO_USER_ID)).toBe(true)
    // Data buatan pengguna tetap ada, contoh lengkap ikut terisi.
    const wallets = await db.wallets.where('user_id').equals(DEMO_USER_ID).toArray()
    expect(wallets).toHaveLength(3)
    expect(wallets.some(w => w.name === 'Dompet Utama')).toBe(true)
    expect(await db.tasks.where('user_id').equals(DEMO_USER_ID).count()).toBe(5)
    expect(await db.transactions.where('user_id').equals(DEMO_USER_ID).count()).toBe(10)
    expect(await db.members.where('user_id').equals(DEMO_USER_ID).count()).toBe(5)
    expect(await db.sync_queue.count()).toBe(0)

    // Masuk demo berikutnya tidak menggandakan.
    expect(await seedDemoData(DEMO_USER_ID)).toBe(false)
    expect(await db.wallets.count()).toBe(3)
    expect(await db.tasks.count()).toBe(5)
  })

  it('penanda seed versi lama memicu pengisian modul yang belum ada', async () => {
    localStorage.setItem(DEMO_SEED_FLAG_KEY, '1')
    expect(await seedDemoData(DEMO_USER_ID)).toBe(true)
    expect(await db.budgets.where('user_id').equals(DEMO_USER_ID).count()).toBe(5)
    expect(localStorage.getItem(DEMO_SEED_FLAG_KEY)).toBe(DEMO_SEED_VERSION)
  })
})
