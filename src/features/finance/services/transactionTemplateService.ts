import { db } from '@/lib/db'
import { todayLocalISO } from '@/utils/date'
import * as transactionService from './transactionService'
import type { Transaction, TransactionTemplate } from '@/types'

/**
 * C12 — Template transaksi cepat.
 * Tahap pertama lokal saja (Dexie `transaction_templates`), tanpa
 * sinkronisasi/migrasi server sesuai rencana. Transaksi hasil pemakaian
 * template tetap masuk antrean sync seperti transaksi manual.
 */

export interface TemplateInput {
  name: string
  type: 'income' | 'expense'
  amount: number
  categoryId: string | null
  walletId: string
  note?: string | null
}

export async function listTemplates(userId: string): Promise<TransactionTemplate[]> {
  const rows = await db.transaction_templates.where('user_id').equals(userId).toArray()
  return rows.sort((a, b) => a.created_at.localeCompare(b.created_at))
}

export async function createTemplate(userId: string, input: TemplateInput): Promise<string> {
  const name = input.name.trim()
  if (!name) throw new Error('Nama template tidak boleh kosong.')
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    throw new Error('Nominal template harus lebih dari 0.')
  }
  const now = new Date().toISOString()
  const id = crypto.randomUUID()
  await db.transaction_templates.add({
    id,
    user_id: userId,
    name,
    type: input.type,
    amount: input.amount,
    category_id: input.categoryId,
    wallet_id: input.walletId,
    note: input.note?.trim() ? input.note.trim() : null,
    created_at: now,
    updated_at: now,
  })
  return id
}

/** Simpan transaksi pemasukan/pengeluaran yang ada sebagai template. */
export async function createTemplateFromTransaction(
  userId: string,
  transaction: Transaction,
  name?: string
): Promise<string> {
  if (transaction.type !== 'income' && transaction.type !== 'expense') {
    throw new Error('Hanya pemasukan atau pengeluaran yang bisa dijadikan template.')
  }
  const fallback = transaction.note?.trim() || (transaction.type === 'income' ? 'Pemasukan' : 'Pengeluaran')
  return createTemplate(userId, {
    name: name?.trim() || fallback,
    type: transaction.type,
    amount: transaction.amount,
    categoryId: transaction.category_id,
    walletId: transaction.wallet_id,
    note: transaction.note,
  })
}

export async function deleteTemplate(userId: string, templateId: string): Promise<void> {
  const template = await db.transaction_templates.get(templateId)
  if (!template || template.user_id !== userId) throw new Error('Template tidak ditemukan.')
  await db.transaction_templates.delete(templateId)
}

/**
 * Pakai template sekali ketuk: transaksi bertanggal hari ini (lokal).
 * `amountOverride` memungkinkan nominal diubah sebelum disimpan.
 * Template yatim (dompet/kategori terhapus, bukan milik pengguna, atau
 * dompet nonaktif) ditolak dengan pesan yang bisa ditindaklanjuti.
 */
export async function applyTemplate(
  userId: string,
  templateId: string,
  amountOverride?: number
): Promise<string> {
  const template = await db.transaction_templates.get(templateId)
  if (!template || template.user_id !== userId) throw new Error('Template tidak ditemukan.')

  const wallet = await db.wallets.get(template.wallet_id)
  if (!wallet || wallet.user_id !== userId) {
    throw new Error(`Dompet template "${template.name}" sudah tidak ada. Perbaiki atau hapus template ini.`)
  }
  if (!wallet.is_active) {
    throw new Error(`Dompet template "${template.name}" sedang nonaktif. Perbaiki atau hapus template ini.`)
  }
  if (template.category_id) {
    const category = await db.categories.get(template.category_id)
    if (!category || category.user_id !== userId || !category.is_active) {
      throw new Error(`Kategori template "${template.name}" sudah tidak ada. Perbaiki atau hapus template ini.`)
    }
  }

  const amount = amountOverride ?? template.amount
  const date = todayLocalISO()
  const note = template.note ?? undefined
  return template.type === 'income'
    ? transactionService.createIncome(userId, template.wallet_id, amount, template.category_id, date, note)
    : transactionService.createExpense(userId, template.wallet_id, amount, template.category_id, date, note)
}
