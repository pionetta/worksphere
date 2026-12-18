import { describe, it, expect, beforeEach } from 'vitest'
import { db } from '@/lib/db'
import { todayLocalISO } from '@/utils/date'
import * as walletService from './walletService'
import * as categoryService from './categoryService'
import * as transactionService from './transactionService'
import * as templateService from './transactionTemplateService'
import { getWalletBalance } from './walletBalanceService'

const userId = 'test-user-template'
let walletId: string
let categoryId: string

beforeEach(async () => {
  await db.transaction_templates.clear()
  await db.transactions.clear()
  await db.categories.clear()
  await db.wallets.clear()
  await db.sync_queue.clear()
  walletId = await walletService.createWallet(userId, 'Tunai', 'cash', 100000)
  categoryId = await categoryService.createCategory(userId, 'Transportasi', 'expense')
})

describe('transactionTemplateService (C12)', () => {
  it('membuat template dari transaksi dan memakainya sekali ketuk hari ini', async () => {
    const txId = await transactionService.createExpense(
      userId, walletId, 20000, categoryId, '2026-12-01', 'Bensin'
    )
    const tx = await db.transactions.get(txId)
    const templateId = await templateService.createTemplateFromTransaction(userId, tx!)

    const templates = await templateService.listTemplates(userId)
    expect(templates).toHaveLength(1)
    expect(templates[0]).toMatchObject({
      name: 'Bensin', type: 'expense', amount: 20000,
      category_id: categoryId, wallet_id: walletId, note: 'Bensin',
    })

    const before = await getWalletBalance(walletId)
    const newTxId = await templateService.applyTemplate(userId, templateId)
    const newTx = await db.transactions.get(newTxId)
    expect(newTx).toMatchObject({
      type: 'expense', amount: 20000, category_id: categoryId,
      wallet_id: walletId, note: 'Bensin', transaction_date: todayLocalISO(),
    })
    expect(await getWalletBalance(walletId)).toBe(before - 20000)
  })

  it('nominal bisa diubah sebelum disimpan lewat amountOverride', async () => {
    const templateId = await templateService.createTemplate(userId, {
      name: 'Makan siang', type: 'expense', amount: 15000,
      categoryId, walletId, note: 'Makan siang',
    })
    const txId = await templateService.applyTemplate(userId, templateId, 18000)
    expect((await db.transactions.get(txId))!.amount).toBe(18000)
  })

  it('menghapus template dan menolak template pengguna lain', async () => {
    const templateId = await templateService.createTemplate(userId, {
      name: 'Kopi', type: 'expense', amount: 10000, categoryId, walletId,
    })
    await expect(templateService.deleteTemplate('orang-lain', templateId)).rejects.toThrow()
    await expect(templateService.applyTemplate('orang-lain', templateId)).rejects.toThrow()
    await templateService.deleteTemplate(userId, templateId)
    expect(await templateService.listTemplates(userId)).toHaveLength(0)
  })

  it('template yatim ditolak dengan pesan perbaiki, tanpa transaksi baru', async () => {
    const templateId = await templateService.createTemplate(userId, {
      name: 'Bensin', type: 'expense', amount: 20000, categoryId, walletId,
    })
    await db.wallets.delete(walletId)
    await expect(templateService.applyTemplate(userId, templateId)).rejects.toThrow(/sudah tidak ada/)
    expect(await db.transactions.count()).toBe(0)

    const wallet2 = await walletService.createWallet(userId, 'Bank', 'bank', 0)
    const orphanCategory = await templateService.createTemplate(userId, {
      name: 'Parkir', type: 'expense', amount: 5000, categoryId, walletId: wallet2,
    })
    await db.categories.delete(categoryId)
    await expect(templateService.applyTemplate(userId, orphanCategory)).rejects.toThrow(/Kategori template/)
    expect(await db.transactions.count()).toBe(0)
  })

  it('menolak transfer sebagai template dan nominal tidak valid', async () => {
    const txId = await transactionService.createExpense(userId, walletId, 5000, null, '2026-12-01')
    const tx = await db.transactions.get(txId)
    await expect(
      templateService.createTemplateFromTransaction(userId, { ...tx!, type: 'transfer_out' })
    ).rejects.toThrow()
    await expect(
      templateService.createTemplate(userId, {
        name: 'Nol', type: 'expense', amount: 0, categoryId, walletId,
      })
    ).rejects.toThrow()
  })
})
