import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { FinancePage } from './FinancePage'
import { resolveFinanceTabParam } from '@/features/finance/utils/financeTabs'
import * as walletService from '@/features/finance/services/walletService'

vi.mock('@/lib/authCore', () => ({
  useAuth: () => ({
    user: { id: 'test-user', email: 'test@example.com' },
    isAuthenticated: true,
  }),
  ProtectedRoute: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}))

vi.mock('@/lib/db', () => {
  const Dexie = require('dexie')
  const db = new Dexie('FinanceRencanaDB')
  db.version(1).stores({
    wallets: 'id, user_id, name, type',
    transactions: 'id, user_id, wallet_id, type, category_id, transaction_date, deleted_at',
    budgets: 'id, user_id, category_id, month, year',
    savings_goals: 'id, user_id, name',
    categories: 'id, user_id, name, type',
    recurring: 'id, user_id, is_active, type, amount',
    members: 'id, user_id, name',
    attendance: 'id, user_id, member_id, attendance_date',
    tasks: 'id, user_id, title, status, priority, deadline',
    subtasks: 'id, user_id, task_id',
    sync_queue: 'id, user_id, status, entity',
    wallet_members: 'id, wallet_id, user_id, status, role, created_at',
    workspaces: 'id, owner_id, name, created_at',
    workspace_members: 'id, workspace_id, user_id, status, role, created_at',
    debts: 'id, user_id, type, person_name, status, due_date',
    habits: 'id, user_id, title, frequency, is_archived, created_at',
    habit_logs: 'id, user_id, habit_id, completed_date, created_at',
    wishlists: 'id, user_id, period, priority, status, target_date, created_at',
    journal_entries: 'id, user_id, type, period, category, entry_date, created_at',
    recurring_transactions: 'id, user_id, wallet_id, type, frequency, next_due_date, is_active, created_at',
    profiles: 'id, email, role, is_active, created_at',
    notifications: 'id, user_id, kind, entity_id, is_read, created_at',
    transaction_templates: 'id, user_id, name, type, wallet_id, category_id, created_at',
  })
  return { db }
})

vi.mock('@/hooks/useSyncStatus', () => ({
  useSyncStatus: () => ({
    status: 'synced',
    retry: vi.fn(),
    pendingCount: 0,
  }),
}))

vi.mock('@/hooks/useNetworkStatus', () => ({
  useNetworkStatus: () => 'online',
}))

vi.mock('@/features/finance/hooks/useFinanceSummary', () => ({
  useFinanceSummary: () => ({
    summary: { totalBalance: 1250000, totalIncome: 750000, totalExpense: 250000, netIncome: 500000 },
    loading: false,
    refresh: vi.fn(),
  }),
}))

vi.mock('@/features/finance/services/walletService', () => ({
  getWalletsWithBalance: vi.fn(),
  createWallet: vi.fn().mockResolvedValue({}),
  updateWallet: vi.fn().mockResolvedValue(undefined),
  deactivateWallet: vi.fn().mockResolvedValue(undefined),
  activateWallet: vi.fn().mockResolvedValue(undefined),
  removeWallet: vi.fn().mockResolvedValue(undefined),
}))

vi.mock('@/features/finance/services/transactionService', () => ({
  getTransactions: vi.fn().mockResolvedValue([]),
  createIncome: vi.fn().mockResolvedValue({}),
  createExpense: vi.fn().mockResolvedValue({}),
  createAdjustment: vi.fn().mockResolvedValue({}),
  removeTransaction: vi.fn().mockResolvedValue(undefined),
}))

vi.mock('@/features/finance/services/recurringService', () => ({
  getAllRecurring: vi.fn().mockResolvedValue([]),
  processDueRecurringTransactions: vi.fn().mockResolvedValue([]),
  getRecurringTransactions: vi.fn().mockResolvedValue([]),
  createRecurringTransaction: vi.fn().mockResolvedValue({}),
  updateRecurringTransaction: vi.fn().mockResolvedValue(undefined),
  removeRecurringTransaction: vi.fn().mockResolvedValue(undefined),
}))

vi.mock('@/features/finance/services/budgetService', () => ({
  getBudgetsByMonth: vi.fn().mockResolvedValue([]),
  createBudget: vi.fn().mockResolvedValue({}),
  updateBudget: vi.fn().mockResolvedValue(undefined),
  removeBudget: vi.fn().mockResolvedValue(undefined),
}))

vi.mock('@/features/finance/services/savingsService', () => ({
  getSavingsGoals: vi.fn().mockResolvedValue([]),
  createSavingsGoal: vi.fn().mockResolvedValue({}),
  updateSavingsGoal: vi.fn().mockResolvedValue(undefined),
  addToSavings: vi.fn().mockResolvedValue(undefined),
  removeSavingsGoal: vi.fn().mockResolvedValue(undefined),
}))

vi.mock('@/features/finance/services/categoryService', () => ({
  getAllCategories: vi.fn().mockResolvedValue([
    { id: 'cat-1', user_id: 'test-user', name: 'Makanan', type: 'expense', icon: 'Utensils' },
  ]),
  initializeDefaultCategories: vi.fn().mockResolvedValue(undefined),
  createCategory: vi.fn().mockResolvedValue({}),
  updateCategory: vi.fn().mockResolvedValue(undefined),
  removeCategory: vi.fn().mockResolvedValue(undefined),
}))


describe('FinancePage tab Rencana (B6)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(walletService.getWalletsWithBalance).mockResolvedValue([])
  })

  function renderAt(entry = '/app/finance') {
    return render(
      <MemoryRouter initialEntries={[entry]}>
        <FinancePage />
      </MemoryRouter>
    )
  }

  it('menampilkan tepat 5 tab utama', () => {
    renderAt()
    const tablist = screen.getByRole('tablist', { name: 'Bagian keuangan' })
    const tabs = within(tablist).getAllByRole('tab')
    expect(tabs.map(t => t.textContent)).toEqual([
      'Ringkasan',
      'Dompet',
      'Transaksi',
      'Kategori',
      'Rencana',
    ])
  })

  it('sub-bagian Rencana semuanya dapat dicapai', async () => {
    renderAt()
    await userEvent.click(screen.getByRole('tab', { name: 'Rencana' }))

    const sublist = screen.getByRole('tablist', { name: 'Sub-bagian rencana keuangan' })
    expect(within(sublist).getAllByRole('tab').map(t => t.textContent)).toEqual([
      'Rutin',
      'Anggaran',
      'Tabungan',
      'Utang',
    ])
    expect(screen.getByText('Transaksi Rutin & Tagihan')).toBeInTheDocument()

    await userEvent.click(within(sublist).getByRole('tab', { name: 'Anggaran' }))
    await waitFor(() => expect(screen.getByText('Belum ada anggaran')).toBeInTheDocument())

    await userEvent.click(within(sublist).getByRole('tab', { name: 'Tabungan' }))
    await waitFor(() => expect(screen.getByText('Belum ada target tabungan')).toBeInTheDocument())

    await userEvent.click(within(sublist).getByRole('tab', { name: 'Utang' }))
    await waitFor(() => expect(screen.getByText('Utang & Piutang')).toBeInTheDocument())
  })

  it('deep link tab lama diarahkan ke sub-bagian Rencana', async () => {
    renderAt('/app/finance?tab=budgets')
    expect(screen.getByRole('tab', { name: 'Rencana' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tab', { name: 'Anggaran' })).toHaveAttribute('aria-selected', 'true')
    await waitFor(() => expect(screen.getByText('Belum ada anggaran')).toBeInTheDocument())
  })

  it('navigasi papan ketik antar sub-bagian Rencana', async () => {
    renderAt('/app/finance?tab=recurring')
    const rutin = screen.getByRole('tab', { name: 'Rutin' })
    rutin.focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(screen.getByRole('tab', { name: 'Anggaran' })).toHaveAttribute('aria-selected', 'true')
  })

  it('resolveFinanceTabParam memetakan parameter lama dan baru', () => {
    expect(resolveFinanceTabParam('recurring')).toEqual({ tab: 'rencana', section: 'recurring' })
    expect(resolveFinanceTabParam('budgets')).toEqual({ tab: 'rencana', section: 'budgets' })
    expect(resolveFinanceTabParam('savings')).toEqual({ tab: 'rencana', section: 'savings' })
    expect(resolveFinanceTabParam('debts')).toEqual({ tab: 'rencana', section: 'debts' })
    expect(resolveFinanceTabParam('rencana', 'utang')).toEqual({ tab: 'rencana', section: 'debts' })
    expect(resolveFinanceTabParam('wallets')).toEqual({ tab: 'wallets', section: 'recurring' })
    expect(resolveFinanceTabParam('tidak-ada')).toEqual({ tab: 'summary', section: 'recurring' })
    expect(resolveFinanceTabParam(null)).toEqual({ tab: 'summary', section: 'recurring' })
  })
})
