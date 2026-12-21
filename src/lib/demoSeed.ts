import { db } from '@/lib/db'
import { DEMO_USER_ID } from '@/lib/demoUser'
import { todayLocalISO } from '@/utils/date'
import type {
  Attendance,
  Budget,
  Category,
  Debt,
  Habit,
  HabitLog,
  JournalEntry,
  Member,
  RecurringTransaction,
  SavingsGoal,
  Subtask,
  Task,
  Transaction,
  TransactionTemplate,
  Wallet,
  WishlistItem,
} from '@/types'

// ─── Data contoh mode demo (#5, diperbaiki #6) ───────────────────────────────
// Mode demo harus benar-benar menunjukkan produk: dompet bersaldo, transaksi
// yang jumlahnya selaras dengan saldo, target tabungan yang progresnya berasal
// dari setoran tercatat, tugas beragam status/jatuh tempo, presensi beberapa
// anggota, anggaran, kebiasaan, jurnal, wishlist, utang, transaksi rutin, dan
// template. Semua tanggal relatif terhadap hari ini agar tidak basi.
//
// Seed menulis langsung ke Dexie TANPA antrean sync (repository sengaja
// dilewati karena repository selalu mengantrekan sync) — data contoh tidak
// pernah terkirim ke cloud.
//
// Idempoten dan tahan data lama/sebagian: penanda localStorage berversi.
// Penanda versi terkini = selesai, tidak dicek lagi. Penanda lama ('1') atau
// belum ada (mis. demo lama yang hanya punya satu dompet Rp0 dan satu anggota
// buatan tangan sebelum seed ada) memicu pengisian baris contoh yang HILANG
// saja, dikenali dari ID tetapnya — data buatan pengguna demo tidak dihapus
// atau ditimpa, dan panggilan berikutnya tidak menggandakan apa pun. Penanda
// ikut terhapus saat keluar (clearLocalUserData menghapus kunci `worksphere*`
// dan seluruh Dexie), sehingga masuk demo berikutnya mendapat contoh segar.

export const DEMO_SEED_FLAG_KEY = 'worksphere_demo_seeded'
export const DEMO_SEED_VERSION = '2'

/** ID pengguna demo tetap (sumber tunggal di lib/demoUser). */
export { DEMO_USER_ID }

function demoId(n: number): string {
  return `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
}

function daysAgoISO(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() - days)
  return todayLocalISO(d)
}

function daysFromNowISO(days: number): string {
  return daysAgoISO(-days)
}

/** Tambahkan hanya baris yang ID tetapnya belum ada; kembalikan jumlahnya. */
async function addMissing<T extends { id: string }>(
  table: {
    bulkGet: (ids: string[]) => Promise<(T | undefined)[]>
    bulkAdd: (rows: T[]) => Promise<unknown>
  },
  rows: T[]
): Promise<number> {
  const existing = await table.bulkGet(rows.map(r => r.id))
  const missing = rows.filter((_, i) => !existing[i])
  if (missing.length > 0) await table.bulkAdd(missing)
  return missing.length
}

/**
 * Isi data contoh untuk pengguna demo. Mengembalikan true bila ada baris
 * contoh yang ditambahkan. Aman dipanggil berkali-kali (idempoten) dan tidak
 * menyentuh data pengguna lain maupun data buatan pengguna demo sendiri.
 */
export async function seedDemoData(userId: string): Promise<boolean> {
  if (userId !== DEMO_USER_ID) return false
  try {
    if (localStorage.getItem(DEMO_SEED_FLAG_KEY) === DEMO_SEED_VERSION) return false
  } catch {
    // localStorage tidak tersedia: pemeriksaan ID tetap di bawah menjaga
    // idempotensi.
  }

  const now = new Date().toISOString()
  const base = { user_id: userId, created_at: now, updated_at: now }

  // Kategori memakai nama bawaan aplikasi. Bila initializeDefaultCategories
  // sudah membuat kategori bernama sama dengan ID lain, pakai ID yang ada
  // agar tidak ada kategori duplikat dan referensi tetap menunjuk yang benar.
  const existingCategories = await db.categories.where('user_id').equals(userId).toArray()
  const categoryIdByKey = new Map(existingCategories.map(c => [`${c.name}|${c.type}`, c.id]))

  const categorySeeds: Category[] = [
    { id: demoId(101), name: 'Gaji', type: 'income', icon: null, is_active: true, ...base },
    { id: demoId(102), name: 'Makanan', type: 'expense', icon: null, is_active: true, ...base },
    {
      id: demoId(103),
      name: 'Transportasi',
      type: 'expense',
      icon: null,
      is_active: true,
      ...base,
    },
    { id: demoId(104), name: 'Belanja', type: 'expense', icon: null, is_active: true, ...base },
    { id: demoId(105), name: 'Tagihan', type: 'expense', icon: null, is_active: true, ...base },
    { id: demoId(106), name: 'Hiburan', type: 'expense', icon: null, is_active: true, ...base },
  ]
  const categories = categorySeeds.filter(c => !categoryIdByKey.has(`${c.name}|${c.type}`))
  const catId = (seed: Category): string =>
    categoryIdByKey.get(`${seed.name}|${seed.type}`) ?? seed.id
  const [catGaji, catMakanan, catTransport, catBelanja, catTagihan, catHiburan] = categorySeeds

  const wallets: Wallet[] = [
    {
      id: demoId(201),
      name: 'Dompet Utama (Demo)',
      type: 'bank',
      initial_balance: 2_500_000,
      note: 'Data contoh mode demo',
      is_active: true,
      ...base,
    },
    {
      id: demoId(202),
      name: 'E-Wallet (Demo)',
      type: 'e_wallet',
      initial_balance: 350_000,
      note: 'Data contoh mode demo',
      is_active: true,
      ...base,
    },
  ]
  const [walletUtama, walletEwallet] = wallets

  const tx = (
    n: number,
    wallet: Wallet,
    type: Transaction['type'],
    amount: number,
    category: Category | null,
    daysAgo: number,
    note: string
  ): Transaction => ({
    id: demoId(n),
    wallet_id: wallet.id,
    type,
    amount,
    category_id: category ? catId(category) : null,
    transaction_date: daysAgoISO(daysAgo),
    note,
    transfer_group_id: null,
    deleted_at: null,
    ...base,
  })

  // Saldo akhir yang selaras dengan transaksi di bawah:
  // Dompet Utama 2.500.000 + 5.000.000 gaji − 1.215.000 pengeluaran
  //   − 3.250.000 setoran tabungan = 3.035.000.
  // E-Wallet 350.000 − 65.000 = 285.000.
  const transactions: Transaction[] = [
    tx(301, walletUtama, 'income', 5_000_000, catGaji, 6, 'Gaji bulanan (contoh)'),
    tx(302, walletUtama, 'expense', 750_000, catTagihan, 5, 'Bayar listrik & internet (contoh)'),
    tx(303, walletUtama, 'expense', 285_000, catBelanja, 4, 'Belanja kebutuhan rumah (contoh)'),
    tx(304, walletEwallet, 'expense', 45_000, catMakanan, 2, 'Makan siang (contoh)'),
    tx(305, walletEwallet, 'expense', 20_000, catTransport, 1, 'Ojek online (contoh)'),
    tx(306, walletUtama, 'expense', 120_000, catHiburan, 1, 'Nonton film (contoh)'),
    tx(307, walletUtama, 'expense', 60_000, catMakanan, 0, 'Kopi & camilan (contoh)'),
    // Setoran tabungan tercatat sebagai transfer_out dari dompet sumber,
    // sama seperti addToSavings, dan jumlahnya persis current_amount target.
    tx(
      308,
      walletUtama,
      'transfer_out',
      1_000_000,
      null,
      40,
      'Setoran tabungan: Dana Darurat (Demo)'
    ),
    tx(
      309,
      walletUtama,
      'transfer_out',
      1_000_000,
      null,
      20,
      'Setoran tabungan: Dana Darurat (Demo)'
    ),
    tx(
      310,
      walletUtama,
      'transfer_out',
      1_250_000,
      null,
      3,
      'Setoran tabungan: Dana Darurat (Demo)'
    ),
  ]

  const savingsGoals: SavingsGoal[] = [
    {
      id: demoId(401),
      name: 'Dana Darurat (Demo)',
      target_amount: 10_000_000,
      // = 1.000.000 + 1.000.000 + 1.250.000 setoran tercatat di atas.
      current_amount: 3_250_000,
      deadline: daysFromNowISO(180),
      note: 'Data contoh mode demo',
      ...base,
    },
  ]

  const today = new Date()
  const budget = (n: number, category: Category, amount: number): Budget => ({
    id: demoId(n),
    category_id: catId(category),
    amount,
    month: today.getMonth() + 1,
    year: today.getFullYear(),
    note: 'Anggaran contoh mode demo',
    ...base,
  })
  const budgets: Budget[] = [
    budget(411, catMakanan, 1_500_000),
    budget(412, catTransport, 500_000),
    budget(413, catBelanja, 1_000_000),
    budget(414, catTagihan, 1_000_000),
    budget(415, catHiburan, 500_000),
  ]

  const debts: Debt[] = [
    {
      id: demoId(421),
      type: 'debt',
      person_name: 'Kredit Laptop (Contoh)',
      amount: 6_000_000,
      paid_amount: 2_000_000,
      due_date: daysFromNowISO(14),
      status: 'partially_paid',
      note: 'Data contoh mode demo',
      ...base,
    },
  ]

  const recurring: RecurringTransaction[] = [
    {
      id: demoId(431),
      wallet_id: walletUtama.id,
      category_id: catId(catGaji),
      type: 'income',
      amount: 5_000_000,
      frequency: 'monthly',
      interval_count: 1,
      start_date: daysAgoISO(6),
      end_date: null,
      next_due_date: daysFromNowISO(24),
      last_processed_date: daysAgoISO(6),
      is_active: true,
      auto_record: true,
      note: 'Gaji bulanan (contoh)',
      ...base,
    },
    {
      id: demoId(432),
      wallet_id: walletUtama.id,
      category_id: catId(catTagihan),
      type: 'expense',
      amount: 350_000,
      frequency: 'monthly',
      interval_count: 1,
      start_date: daysAgoISO(5),
      end_date: null,
      next_due_date: daysFromNowISO(25),
      last_processed_date: daysAgoISO(5),
      is_active: true,
      auto_record: false,
      note: 'Internet rumah (contoh)',
      ...base,
    },
  ]

  const templates: TransactionTemplate[] = [
    {
      id: demoId(441),
      name: 'Makan Siang (Contoh)',
      type: 'expense',
      amount: 45_000,
      category_id: catId(catMakanan),
      wallet_id: walletEwallet.id,
      note: 'Makan siang (contoh)',
      ...base,
    },
    {
      id: demoId(442),
      name: 'Ojek Online (Contoh)',
      type: 'expense',
      amount: 20_000,
      category_id: catId(catTransport),
      wallet_id: walletEwallet.id,
      note: 'Ojek online (contoh)',
      ...base,
    },
  ]

  const task = (
    n: number,
    title: string,
    status: Task['status'],
    priority: Task['priority'],
    dueInDays: number | null
  ): Task => ({
    id: demoId(n),
    workspace_id: null,
    assignee_id: null,
    title,
    description: 'Tugas contoh mode demo — silakan ubah atau hapus.',
    status,
    priority,
    timeframe: 'daily',
    category: 'Pekerjaan',
    due_date: dueInDays === null ? null : `${daysFromNowISO(dueInDays)}T09:00:00.000Z`,
    reminder_at: null,
    completed_at: status === 'completed' ? now : null,
    deleted_at: null,
    ...base,
  })

  const tasks: Task[] = [
    task(501, 'Susun laporan mingguan (contoh)', 'in_progress', 'high', 0),
    task(502, 'Rapat koordinasi tim (contoh)', 'todo', 'medium', 1),
    task(503, 'Perbarui data kehadiran (contoh)', 'todo', 'medium', 3),
    task(504, 'Arsipkan dokumen bulan lalu (contoh)', 'completed', 'low', -1),
    task(505, 'Kirim rekap presensi (contoh)', 'todo', 'urgent', -1),
  ]

  const subtasks: Subtask[] = [
    {
      id: demoId(511),
      task_id: demoId(501),
      title: 'Kumpulkan data minggu ini (contoh)',
      is_completed: true,
      position: 0,
      ...base,
    },
    {
      id: demoId(512),
      task_id: demoId(501),
      title: 'Tulis ringkasan laporan (contoh)',
      is_completed: false,
      position: 1,
      ...base,
    },
  ]

  const habits: Habit[] = [
    {
      id: demoId(521),
      title: 'Olahraga pagi (contoh)',
      description: 'Kebiasaan contoh mode demo',
      icon: '💪',
      color: '#22c55e',
      frequency: 'daily',
      target_days: [1, 2, 3, 4, 5, 6, 7],
      target_per_day: 1,
      is_archived: false,
      ...base,
    },
    {
      id: demoId(522),
      title: 'Baca buku 15 menit (contoh)',
      description: 'Kebiasaan contoh mode demo',
      icon: '📚',
      color: '#3b82f6',
      frequency: 'daily',
      target_days: [1, 2, 3, 4, 5, 6, 7],
      target_per_day: 1,
      is_archived: false,
      ...base,
    },
  ]

  const habitLogs: HabitLog[] = habits.flatMap((habit, h) =>
    [2, 1, 0]
      // Hari ini kebiasaan kedua belum dicatat agar tampilannya realistis.
      .filter(daysAgo => !(h === 1 && daysAgo === 0))
      .map((daysAgo, i) => ({
        id: demoId(531 + h * 10 + i),
        habit_id: habit.id,
        completed_date: daysAgoISO(daysAgo),
        count: 1,
        notes: null,
        ...base,
      }))
  )

  const journalEntries: JournalEntry[] = [
    {
      id: demoId(551),
      title: 'Mulai mencatat keuangan (contoh)',
      content: 'Hari ini mulai mencatat pemasukan dan pengeluaran agar arus kas terlihat jelas.',
      type: 'note',
      period: 'daily',
      category: 'finance',
      icon_tag: 'sparkles',
      entry_date: daysAgoISO(1),
      ...base,
    },
    {
      id: demoId(552),
      title: 'Target tabungan tercapai sepertiga (contoh)',
      content: 'Setoran rutin membuat dana darurat mencapai sepertiga target.',
      type: 'achievement',
      period: 'daily',
      category: 'finance',
      icon_tag: 'trophy',
      entry_date: daysAgoISO(0),
      ...base,
    },
  ]

  const wishlists: WishlistItem[] = [
    {
      id: demoId(561),
      title: 'Sepatu lari (contoh)',
      estimated_price: 850_000,
      period: 'monthly',
      priority: 'medium',
      target_date: daysFromNowISO(30),
      url: null,
      note: 'Data contoh mode demo',
      status: 'pending',
      achieved_at: null,
      ...base,
    },
    {
      id: demoId(562),
      title: 'Kursus daring (contoh)',
      estimated_price: 499_000,
      period: 'monthly',
      priority: 'high',
      target_date: daysFromNowISO(45),
      url: null,
      note: 'Data contoh mode demo',
      status: 'pending',
      achieved_at: null,
      ...base,
    },
  ]

  const members: Member[] = ['Andi', 'Budi', 'Citra', 'Dewi'].map((name, i) => ({
    id: demoId(601 + i),
    name: `${name} (Contoh)`,
    note: 'Anggota contoh mode demo',
    is_active: true,
    ...base,
  }))

  const attendance: Attendance[] = members.flatMap((member, i) =>
    [2, 1, 0].map(daysAgo => ({
      id: demoId(701 + daysAgo * 10 + i),
      member_id: member.id,
      attendance_date: daysAgoISO(daysAgo),
      // Satu anggota contoh tidak hadir hari ini agar rekap realistis.
      status: (daysAgo === 0 && i === members.length - 1
        ? 'absent'
        : 'present') as Attendance['status'],
      note: null,
      ...base,
    }))
  )

  const tables = [
    db.categories,
    db.wallets,
    db.transactions,
    db.savings_goals,
    db.budgets,
    db.debts,
    db.recurring_transactions,
    db.transaction_templates,
    db.tasks,
    db.subtasks,
    db.habits,
    db.habit_logs,
    db.journal_entries,
    db.wishlists,
    db.members,
    db.attendance,
  ]

  let added = 0
  await db.transaction('rw', tables, async () => {
    added += await addMissing(db.categories, categories)
    added += await addMissing(db.wallets, wallets)
    added += await addMissing(db.transactions, transactions)
    added += await addMissing(db.savings_goals, savingsGoals)
    added += await addMissing(db.budgets, budgets)
    added += await addMissing(db.debts, debts)
    added += await addMissing(db.recurring_transactions, recurring)
    added += await addMissing(db.transaction_templates, templates)
    added += await addMissing(db.tasks, tasks)
    added += await addMissing(db.subtasks, subtasks)
    added += await addMissing(db.habits, habits)
    added += await addMissing(db.habit_logs, habitLogs)
    added += await addMissing(db.journal_entries, journalEntries)
    added += await addMissing(db.wishlists, wishlists)
    added += await addMissing(db.members, members)
    added += await addMissing(db.attendance, attendance)
  })

  try {
    localStorage.setItem(DEMO_SEED_FLAG_KEY, DEMO_SEED_VERSION)
  } catch {
    /* abaikan */
  }
  return added > 0
}
