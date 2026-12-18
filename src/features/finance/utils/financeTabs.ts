export type FinanceTab = 'summary' | 'wallets' | 'transactions' | 'categories' | 'rencana'

export type RencanaSection = 'recurring' | 'budgets' | 'savings' | 'debts'

const TAB_PARAM_MAP: Record<string, { tab: FinanceTab; section?: RencanaSection }> = {
  summary: { tab: 'summary' },
  ringkasan: { tab: 'summary' },
  wallets: { tab: 'wallets' },
  dompet: { tab: 'wallets' },
  transactions: { tab: 'transactions' },
  transaksi: { tab: 'transactions' },
  categories: { tab: 'categories' },
  kategori: { tab: 'categories' },
  rencana: { tab: 'rencana' },
  // Deep link lama: tab yang kini menjadi sub-bagian Rencana.
  recurring: { tab: 'rencana', section: 'recurring' },
  rutin: { tab: 'rencana', section: 'recurring' },
  budgets: { tab: 'rencana', section: 'budgets' },
  anggaran: { tab: 'rencana', section: 'budgets' },
  savings: { tab: 'rencana', section: 'savings' },
  tabungan: { tab: 'rencana', section: 'savings' },
  debts: { tab: 'rencana', section: 'debts' },
  utang: { tab: 'rencana', section: 'debts' },
}

export function resolveFinanceTabParam(
  param: string | null,
  sectionParam?: string | null
): { tab: FinanceTab; section: RencanaSection } {
  const resolved = param ? TAB_PARAM_MAP[param.toLowerCase()] : undefined
  const sectionFromParam = sectionParam
    ? TAB_PARAM_MAP[sectionParam.toLowerCase()]?.section
    : undefined
  return {
    tab: resolved?.tab ?? 'summary',
    section: resolved?.section ?? sectionFromParam ?? 'recurring',
  }
}

