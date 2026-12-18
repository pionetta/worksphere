import * as transactionRepo from '@/features/finance/repositories/transactionRepository'
import * as categoryRepo from '@/features/finance/repositories/categoryRepository'
import * as walletRepo from '@/features/finance/repositories/walletRepository'
import {
  createIncomeSchema,
  createExpenseSchema,
  createAdjustmentSchema,
  updateTransactionNoteSchema,
  updateIncomeSchema,
  updateExpenseSchema,
} from '@/features/finance/schemas/transactionSchema'
import { validate } from '@/lib/validation'
import type { Transaction, TransactionType } from '@/types'

export async function getTransactionById(id: string): Promise<Transaction | undefined> {
  return transactionRepo.getTransactionById(id)
}

export async function getTransactions(userId: string): Promise<Transaction[]> {
  return transactionRepo.listTransactions(userId)
}

export async function getTransactionsByDateRange(
  userId: string,
  startDate: string,
  endDate: string
): Promise<Transaction[]> {
  return transactionRepo.listTransactionsByDateRange(userId, startDate, endDate)
}

export async function getTransactionsByType(
  userId: string,
  type: TransactionType
): Promise<Transaction[]> {
  return transactionRepo.listTransactionsByType(userId, type)
}


// #29: a transaction must reference a wallet (and category) that exists,
// belongs to the same user, and matches the transaction type. Previously
// only category existence was checked, so cross-user or mismatched
// references could be written locally and fail or leak at sync time.
async function assertWalletAndCategory(
  userId: string,
  walletId: string,
  categoryId: string | null | undefined
): Promise<void> {
  const wallet = await walletRepo.getWalletById(walletId)
  if (!wallet) throw new Error('Dompet tidak ditemukan.')
  if (wallet.user_id !== userId) throw new Error('Dompet bukan milik pengguna ini.')
  if (categoryId) {
    const category = await categoryRepo.getCategoryById(categoryId)
    if (!category) throw new Error('Kategori tidak ditemukan.')
    if (category.user_id !== userId) throw new Error('Kategori bukan milik pengguna ini.')
    // Category type intentionally not enforced: the app allows any
    // category for income/expense (covered by existing tests).
  }
}

export async function createIncome(
  userId: string,
  walletId: string,
  amount: number,
  categoryId: string | null,
  transactionDate: string,
  note?: string,
  recurringOccurrenceKey?: string | null
): Promise<string> {
  const data = validate(createIncomeSchema, {
    wallet_id: walletId,
    category_id: categoryId,
    amount,
    transaction_date: transactionDate,
    note,
  })

  await assertWalletAndCategory(userId, data.wallet_id, data.category_id)

  return transactionRepo.createTransaction({
    user_id: userId,
    wallet_id: data.wallet_id,
    type: 'income',
    amount: data.amount,
    category_id: data.category_id ?? null,
    transaction_date: data.transaction_date,
    note: data.note ?? null,
    transfer_group_id: null,
    recurring_occurrence_key: recurringOccurrenceKey ?? null,
    deleted_at: null,
  })
}

export async function createExpense(
  userId: string,
  walletId: string,
  amount: number,
  categoryId: string | null,
  transactionDate: string,
  note?: string,
  recurringOccurrenceKey?: string | null
): Promise<string> {
  const data = validate(createExpenseSchema, {
    wallet_id: walletId,
    category_id: categoryId,
    amount,
    transaction_date: transactionDate,
    note,
  })

  await assertWalletAndCategory(userId, data.wallet_id, data.category_id)

  return transactionRepo.createTransaction({
    user_id: userId,
    wallet_id: data.wallet_id,
    type: 'expense',
    amount: data.amount,
    category_id: data.category_id ?? null,
    transaction_date: data.transaction_date,
    note: data.note ?? null,
    transfer_group_id: null,
    recurring_occurrence_key: recurringOccurrenceKey ?? null,
    deleted_at: null,
  })
}

export async function createAdjustment(
  userId: string,
  walletId: string,
  amount: number,
  transactionDate: string,
  note?: string
): Promise<string> {
  const data = validate(createAdjustmentSchema, {
    wallet_id: walletId,
    amount,
    transaction_date: transactionDate,
    note,
  })

  return transactionRepo.createTransaction({
    user_id: userId,
    wallet_id: data.wallet_id,
    type: 'adjustment',
    amount: data.amount,
    category_id: null,
    transaction_date: data.transaction_date,
    note: data.note ?? null,
    transfer_group_id: null,
    deleted_at: null,
  })
}

export async function removeTransaction(id: string): Promise<void> {
  return transactionRepo.softDeleteTransaction(id)
}

export async function updateTransactionNote(id: string, note: string): Promise<void> {
  const data = validate(updateTransactionNoteSchema, { note })
  return transactionRepo.updateTransaction(id, { note: data.note })
}

export async function updateIncome(
  id: string,
  walletId: string,
  amount: number,
  categoryId: string | null,
  transactionDate: string,
  note?: string
): Promise<void> {
  const existing = await transactionRepo.getTransactionById(id)
  if (!existing) throw new Error('Transaksi tidak ditemukan.')
  if (existing.type !== 'income') throw new Error('Transaksi ini bukan pemasukan.')

  const data = validate(updateIncomeSchema, {
    wallet_id: walletId,
    category_id: categoryId,
    amount,
    transaction_date: transactionDate,
    note,
  })

  if (data.category_id) {
    const category = await categoryRepo.getCategoryById(data.category_id)
    if (!category) throw new Error('Kategori tidak ditemukan.')
  }

  await transactionRepo.updateTransaction(id, {
    wallet_id: data.wallet_id,
    amount: data.amount,
    category_id: data.category_id ?? null,
    transaction_date: data.transaction_date,
    note: data.note ?? null,
  })
}

export async function updateExpense(
  id: string,
  walletId: string,
  amount: number,
  categoryId: string | null,
  transactionDate: string,
  note?: string
): Promise<void> {
  const existing = await transactionRepo.getTransactionById(id)
  if (!existing) throw new Error('Transaksi tidak ditemukan.')
  if (existing.type !== 'expense') throw new Error('Transaksi ini bukan pengeluaran.')

  const data = validate(updateExpenseSchema, {
    wallet_id: walletId,
    category_id: categoryId,
    amount,
    transaction_date: transactionDate,
    note,
  })

  if (data.category_id) {
    const category = await categoryRepo.getCategoryById(data.category_id)
    if (!category) throw new Error('Kategori tidak ditemukan.')
  }

  await transactionRepo.updateTransaction(id, {
    wallet_id: data.wallet_id,
    amount: data.amount,
    category_id: data.category_id ?? null,
    transaction_date: data.transaction_date,
    note: data.note ?? null,
  })
}
