import { db } from '@/lib/db'
import * as savingsRepo from '@/features/finance/repositories/savingsRepository'
import {
  createSavingsGoalSchema,
  updateSavingsGoalSchema,
  addToSavingsSchema,
  withdrawFromSavingsSchema,
} from '@/features/finance/schemas/savingsSchema'
import { validate } from '@/lib/validation'
import { queueCreate, queueUpdate } from '@/lib/sync/syncHelper'
import { todayLocalISO } from '@/utils/date'
import type { SavingsGoal, Transaction, Wallet } from '@/types'

export async function getSavingsGoals(userId: string): Promise<SavingsGoal[]> {
  return savingsRepo.listSavingsGoals(userId)
}

export async function getSavingsGoalById(id: string): Promise<SavingsGoal | undefined> {
  return savingsRepo.getSavingsGoalById(id)
}

export async function createSavingsGoal(
  userId: string,
  name: string,
  targetAmount: number,
  deadline?: string | null,
  note?: string
): Promise<string> {
  const data = validate(createSavingsGoalSchema, {
    name,
    target_amount: targetAmount,
    current_amount: 0,
    deadline: deadline ?? null,
    note,
  })

  return savingsRepo.createSavingsGoal({
    user_id: userId,
    name: data.name,
    target_amount: data.target_amount,
    current_amount: data.current_amount,
    deadline: data.deadline ?? null,
    note: data.note ?? null,
  })
}

export async function updateSavingsGoal(
  id: string,
  data: Partial<
    Pick<SavingsGoal, 'name' | 'target_amount' | 'current_amount' | 'deadline' | 'note'>
  >
): Promise<void> {
  const parsed = validate(updateSavingsGoalSchema, {
    name: data.name,
    target_amount: data.target_amount,
    current_amount: data.current_amount,
    deadline: data.deadline ?? undefined,
    note: data.note ?? undefined,
  })

  const updateData: Partial<
    Pick<SavingsGoal, 'name' | 'target_amount' | 'current_amount' | 'deadline' | 'note'>
  > = {}
  if (parsed.name !== undefined) updateData.name = parsed.name
  if (parsed.target_amount !== undefined) updateData.target_amount = parsed.target_amount
  if (parsed.current_amount !== undefined) updateData.current_amount = parsed.current_amount
  if (data.deadline !== undefined) updateData.deadline = parsed.deadline ?? null
  if (data.note !== undefined) updateData.note = parsed.note ?? null

  return savingsRepo.updateSavingsGoal(id, updateData)
}

/**
 * Saldo dompet dihitung dari initial_balance + transaksi aktif
 * (pola walletBalanceService/transferService). Dihitung di dalam
 * transaksi Dexie agar pemeriksaan saldo tidak balapan dengan mutasi lain.
 */
async function computeWalletBalanceInsideTx(wallet: Wallet): Promise<number> {
  const transactions = await db.transactions
    .where('wallet_id')
    .equals(wallet.id)
    .and(t => t.deleted_at === null)
    .toArray()
  let balance = wallet.initial_balance
  for (const t of transactions) {
    if (t.type === 'income' || t.type === 'transfer_in' || t.type === 'adjustment') {
      balance += t.amount
    } else {
      balance -= t.amount
    }
  }
  return balance
}

/**
 * Setor ke tujuan tabungan (#4). Bila `sourceWalletId` dipilih, saldo
 * dompet sumber dikurangi sebesar setoran lewat transaksi `transfer_out`
 * (bukan `expense`, agar tidak menggelembungkan total pengeluaran) dan
 * kedua perubahan + antrean sync ditulis atomik dalam satu transaksi
 * Dexie. Tanpa dompet sumber, perilaku lama dipertahankan: hanya
 * `current_amount` yang bertambah (dana dari luar aplikasi).
 */
export async function addToSavings(
  id: string,
  amount: number,
  sourceWalletId?: string | null
): Promise<void> {
  const data = validate(addToSavingsSchema, {
    amount,
    source_wallet_id: sourceWalletId ?? null,
  })
  const timestamp = new Date().toISOString()

  await db.transaction(
    'rw',
    [db.savings_goals, db.wallets, db.transactions, db.sync_queue],
    async () => {
      const goal = await db.savings_goals.get(id)
      if (!goal) throw new Error('Tujuan tabungan tidak ditemukan.')

      let sourceWallet: Wallet | undefined
      if (data.source_wallet_id) {
        sourceWallet = await db.wallets.get(data.source_wallet_id)
        if (!sourceWallet || sourceWallet.user_id !== goal.user_id) {
          throw new Error('Dompet sumber tidak ditemukan.')
        }
        if (!sourceWallet.is_active) {
          throw new Error('Dompet sumber tidak aktif.')
        }
        const balance = await computeWalletBalanceInsideTx(sourceWallet)
        if (balance < data.amount) {
          throw new Error(
            'Saldo dompet sumber tidak mencukupi untuk setoran ini. Pilih dompet lain atau kurangi nominal.'
          )
        }
      }

      const updatedGoal: SavingsGoal = {
        ...goal,
        current_amount: goal.current_amount + data.amount,
        updated_at: timestamp,
      }
      await db.savings_goals.put(updatedGoal)
      await queueUpdate(goal.user_id, 'savings_goal', id, { ...updatedGoal })

      if (sourceWallet) {
        const transaction: Transaction = {
          id: crypto.randomUUID(),
          user_id: goal.user_id,
          wallet_id: sourceWallet.id,
          type: 'transfer_out',
          amount: data.amount,
          category_id: null,
          transaction_date: todayLocalISO(),
          note: `Setoran tabungan: ${goal.name}`,
          transfer_group_id: null,
          deleted_at: null,
          created_at: timestamp,
          updated_at: timestamp,
        }
        await db.transactions.add(transaction)
        await queueCreate(goal.user_id, 'transaction', transaction.id, { ...transaction })
      }
    }
  )
}

export async function withdrawFromSavings(id: string, amount: number): Promise<void> {
  const data = validate(withdrawFromSavingsSchema, { amount })
  return db.transaction('rw', db.savings_goals, db.sync_queue, async () => {
    const goal = await savingsRepo.getSavingsGoalById(id)
    if (!goal) throw new Error('Tujuan tabungan tidak ditemukan.')
    if (data.amount > goal.current_amount) {
      throw new Error('Nominal penarikan melebihi saldo tabungan saat ini.')
    }
    return savingsRepo.updateSavingsGoal(id, {
      current_amount: goal.current_amount - data.amount,
    })
  })
}

export async function removeSavingsGoal(id: string): Promise<void> {
  return savingsRepo.deleteSavingsGoal(id)
}

export function calculateProgress(current: number, target: number): number {
  if (target <= 0) return 0
  return Math.min(Math.round((current / target) * 100), 100)
}
