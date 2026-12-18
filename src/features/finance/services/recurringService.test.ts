import { describe, it, expect, beforeEach } from 'vitest'
import { db } from '@/lib/db'
import * as recurringService from './recurringService'
import * as walletService from './walletService'
import * as transactionService from './transactionService'

describe('recurringService', () => {
  const userId = 'user-test-recurring-1'
  let walletId: string

  beforeEach(async () => {
    await db.recurring_transactions.clear()
    await db.transactions.clear()
    await db.wallets.clear()

    walletId = await walletService.createWallet(userId, 'Dompet Utama', 'bank', 1000000)
  })

  it('calculates next due dates accurately for different frequencies', () => {
    expect(recurringService.calculateNextDueDate('2026-09-01', 'daily', 1)).toBe('2026-09-02')
    expect(recurringService.calculateNextDueDate('2026-09-01', 'weekly', 1)).toBe('2026-09-08')
    expect(recurringService.calculateNextDueDate('2026-09-01', 'monthly', 1)).toBe('2026-10-01')
    expect(recurringService.calculateNextDueDate('2026-09-01', 'yearly', 1)).toBe('2027-09-01')
  })

  it('creates and lists recurring transactions', async () => {
    const id = await recurringService.createRecurringTransaction(userId, {
      wallet_id: walletId,
      type: 'expense',
      amount: 150000,
      frequency: 'monthly',
      start_date: '2026-09-05',
      auto_record: true,
      note: 'Spotify Family',
    })

    expect(id).toBeDefined()

    const list = await recurringService.getAllRecurring(userId)
    expect(list).toHaveLength(1)
    expect(list[0].amount).toBe(150000)
    expect(list[0].next_due_date).toBe('2026-09-05')
  })

  it('processes due auto_record recurring transactions and updates wallet', async () => {
    await recurringService.createRecurringTransaction(userId, {
      wallet_id: walletId,
      type: 'expense',
      amount: 200000,
      frequency: 'monthly',
      start_date: '2026-08-20',
      auto_record: true,
      note: 'Tagihan Listrik',
    })

    // Process as of today 2026-08-27 (due date 2026-08-20 is due)
    const processed = await recurringService.processDueRecurringTransactions(userId, '2026-08-27')
    expect(processed).toBe(1)

    // Check transaction created
    const txs = await db.transactions.where('wallet_id').equals(walletId).toArray()
    expect(txs).toHaveLength(1)
    expect(txs[0].amount).toBe(200000)
    expect(txs[0].type).toBe('expense')
    expect(txs[0].recurring_occurrence_key).toMatch(/^recurring:.+:2026-08-20$/)

    // Check recurring transaction next_due_date advanced to next month (2026-09-20)
    const list = await recurringService.getAllRecurring(userId)
    expect(list[0].next_due_date).toBe('2026-09-20')
    expect(list[0].last_processed_date).toBe('2026-08-20')
  })

  it('manually executes recurring transaction on demand', async () => {
    const id = await recurringService.createRecurringTransaction(userId, {
      wallet_id: walletId,
      type: 'income',
      amount: 5000000,
      frequency: 'monthly',
      start_date: '2026-09-01',
      auto_record: false,
      note: 'Gaji Bulanan',
    })

    await recurringService.executeRecurringTransaction(id, '2026-08-27')

    const txs = await db.transactions.where('wallet_id').equals(walletId).toArray()
    expect(txs).toHaveLength(1)
    expect(txs[0].amount).toBe(5000000)
    expect(txs[0].type).toBe('income')

    const list = await recurringService.getAllRecurring(userId)
    expect(list[0].next_due_date).toBe('2026-10-01')
  })
})

describe('calculateNextDueDate month-end clamp (#33)', () => {
  it('clamps Jan 31 + 1 month to Feb 28 instead of overflowing', () => {
    expect(recurringService.calculateNextDueDate('2026-01-31', 'monthly', 1)).toBe('2026-02-28')
  })
  it('clamps to Feb 29 in a leap year', () => {
    expect(recurringService.calculateNextDueDate('2028-01-31', 'monthly', 1)).toBe('2028-02-29')
  })
  it('clamps Feb 29 + 1 year to Feb 28', () => {
    expect(recurringService.calculateNextDueDate('2028-02-29', 'yearly', 1)).toBe('2029-02-28')
  })
})

describe('recurring occurrence key (#33)', () => {
  it('same occurrence yields the same key on every device', () => {
    const a = recurringService.recurringOccurrenceKey('rec-1', '2026-09-05')
    const b = recurringService.recurringOccurrenceKey('rec-1', '2026-09-05')
    expect(a).toBe(b)
    expect(a).toBe('recurring:rec-1:2026-09-05')
  })
  it('manual transactions keep a null key and stay exempt', async () => {
    const userId = 'user-test-recurring-1'
    const walletId = await walletService.createWallet(userId, 'Manual', 'cash', 100000)
    await transactionService.createExpense(userId, walletId, 5000, null, '2026-09-05', 'manual')
    const txs = await db.transactions.where('wallet_id').equals(walletId).toArray()
    expect(txs).toHaveLength(1)
    expect(txs[0].recurring_occurrence_key ?? null).toBeNull()
  })
  it('different scheduled dates or rows yield different keys', () => {
    expect(recurringService.recurringOccurrenceKey('rec-1', '2026-09-05')).not.toBe(
      recurringService.recurringOccurrenceKey('rec-1', '2026-10-05')
    )
    expect(recurringService.recurringOccurrenceKey('rec-1', '2026-09-05')).not.toBe(
      recurringService.recurringOccurrenceKey('rec-2', '2026-09-05')
    )
  })
})
