import { db } from '@/lib/db'
import { DEMO_USER_ID } from '@/lib/demoUser'
import { todayLocalISO } from '@/utils/date'
import type {
  Attendance,
  Category,
  Member,
  SavingsGoal,
  Task,
  Transaction,
  Wallet,
} from '@/types'

// ─── Data contoh mode demo (#5) ───────────────────────────────────────────────
// Mode demo sebelumnya kosong total sehingga fitur tidak bisa dicoba.
// Seed ini menulis data contoh realistis HANYA untuk pengguna demo tetap,
// langsung ke Dexie TANPA antrean sync (repository sengaja dilewati karena
// repository selalu mengantrekan sync) — data contoh tidak pernah terkirim
// ke cloud. Idempotent: ID tetap + penanda localStorage, dan hanya berjalan
// saat akun demo masih benar-benar kosong, jadi data yang sudah dibuat atau
// dihapus pengguna demo tidak ditimpa/dihidupkan lagi. Penanda ikut terhapus
// saat keluar (clearLocalUserData menghapus kunci `worksphere*`), sehingga
// masuk demo berikutnya setelah keluar mendapat data contoh segar lagi.

export const DEMO_SEED_FLAG_KEY = 'worksphere_demo_seeded'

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

/**
 * Isi data contoh untuk pengguna demo. Mengembalikan true bila seed
 * dijalankan. Aman dipanggil berkali-kali (idempotent) dan tidak menyentuh
 * data pengguna lain.
 */
export async function seedDemoData(userId: string): Promise<boolean> {
  if (userId !== DEMO_USER_ID) return false
  try {
    if (localStorage.getItem(DEMO_SEED_FLAG_KEY)) return false
  } catch {
    // localStorage tidak tersedia: tetap lanjut, pemeriksaan kekosongan
    // di bawah menjaga idempotensi.
  }

  const [walletCount, taskCount, memberCount] = await Promise.all([
    db.wallets.where('user_id').equals(userId).count(),
    db.tasks.where('user_id').equals(userId).count(),
    db.members.where('user_id').equals(userId).count(),
  ])
  if (walletCount > 0 || taskCount > 0 || memberCount > 0) {
    // Akun demo sudah punya data (buatan pengguna atau seed lama):
    // jangan tambahkan apa pun, cukup tandai agar tidak dicek terus.
    try {
      localStorage.setItem(DEMO_SEED_FLAG_KEY, '1')
    } catch {
      /* abaikan */
    }
    return false
  }

  const now = new Date().toISOString()
  const base = { user_id: userId, created_at: now, updated_at: now }

  // Kategori memakai nama bawaan aplikasi agar initializeDefaultCategories
  // melihatnya sudah ada dan tidak membuat duplikat.
  const categories: Category[] = [
    { id: demoId(101), name: 'Gaji', type: 'income', icon: null, is_active: true, ...base },
    { id: demoId(102), name: 'Makanan', type: 'expense', icon: null, is_active: true, ...base },
    { id: demoId(103), name: 'Transportasi', type: 'expense', icon: null, is_active: true, ...base },
    { id: demoId(104), name: 'Belanja', type: 'expense', icon: null, is_active: true, ...base },
    { id: demoId(105), name: 'Tagihan', type: 'expense', icon: null, is_active: true, ...base },
    { id: demoId(106), name: 'Hiburan', type: 'expense', icon: null, is_active: true, ...base },
  ]
  const [catGaji, catMakanan, catTransport, catBelanja, catTagihan, catHiburan] = categories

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
    category_id: category?.id ?? null,
    transaction_date: daysAgoISO(daysAgo),
    note,
    transfer_group_id: null,
    deleted_at: null,
    ...base,
  })

  const transactions: Transaction[] = [
    tx(301, walletUtama, 'income', 5_000_000, catGaji, 6, 'Gaji bulanan (contoh)'),
    tx(302, walletUtama, 'expense', 750_000, catTagihan, 5, 'Bayar listrik & internet (contoh)'),
    tx(303, walletUtama, 'expense', 285_000, catBelanja, 4, 'Belanja kebutuhan rumah (contoh)'),
    tx(304, walletEwallet, 'expense', 45_000, catMakanan, 2, 'Makan siang (contoh)'),
    tx(305, walletEwallet, 'expense', 20_000, catTransport, 1, 'Ojek online (contoh)'),
    tx(306, walletUtama, 'expense', 120_000, catHiburan, 1, 'Nonton film (contoh)'),
    tx(307, walletUtama, 'expense', 60_000, catMakanan, 0, 'Kopi & camilan (contoh)'),
  ]

  const savingsGoals: SavingsGoal[] = [
    {
      id: demoId(401),
      name: 'Dana Darurat (Demo)',
      target_amount: 10_000_000,
      current_amount: 3_250_000,
      deadline: daysFromNowISO(180),
      note: 'Data contoh mode demo',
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
    task(503, 'Perbarui data kehadiran (contoh)', 'todo', 'medium', 2),
    task(504, 'Arsipkan dokumen bulan lalu (contoh)', 'completed', 'low', -1),
  ]

  const members: Member[] = ['Andi', 'Budi', 'Citra', 'Dewi'].map((name, i) => ({
    id: demoId(601 + i),
    name: `${name} (Contoh)`,
    note: 'Anggota contoh mode demo',
    is_active: true,
    ...base,
  }))

  const attendance: Attendance[] = members.flatMap((member, i) => [
    {
      id: demoId(701 + i),
      member_id: member.id,
      attendance_date: daysAgoISO(1),
      status: 'present' as const,
      note: null,
      ...base,
    },
    {
      id: demoId(711 + i),
      member_id: member.id,
      attendance_date: daysAgoISO(0),
      // Satu anggota contoh belum hadir agar rekap terlihat realistis.
      status: (i === members.length - 1 ? 'absent' : 'present') as Attendance['status'],
      note: null,
      ...base,
    },
  ])

  await db.transaction(
    'rw',
    [db.categories, db.wallets, db.transactions, db.savings_goals, db.tasks, db.members, db.attendance],
    async () => {
      await db.categories.bulkAdd(categories)
      await db.wallets.bulkAdd(wallets)
      await db.transactions.bulkAdd(transactions)
      await db.savings_goals.bulkAdd(savingsGoals)
      await db.tasks.bulkAdd(tasks)
      await db.members.bulkAdd(members)
      await db.attendance.bulkAdd(attendance)
    }
  )

  try {
    localStorage.setItem(DEMO_SEED_FLAG_KEY, '1')
  } catch {
    /* abaikan */
  }
  return true
}
