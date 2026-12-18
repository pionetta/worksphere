import { Pencil, Trash2, Zap } from 'lucide-react'
import { formatCurrency } from '@/utils/currency'
import type { TransactionTemplate } from '@/types'

interface TransactionTemplateChipsProps {
  templates: TransactionTemplate[]
  walletMap?: Record<string, string>
  categoryMap?: Record<string, string>
  onApply: (template: TransactionTemplate) => void
  /** Buka form terisi template agar nominal bisa diubah sebelum disimpan. */
  onEditAmount: (template: TransactionTemplate) => void
  onDelete: (template: TransactionTemplate) => void
}

/**
 * C12 — chip template transaksi cepat di tab Transaksi.
 * Ketuk chip = transaksi tercatat sekali ketuk (tanggal hari ini);
 * ikon pensil membuka form terisi untuk mengubah nominal dulu.
 */
export function TransactionTemplateChips({
  templates,
  walletMap = {},
  categoryMap = {},
  onApply,
  onEditAmount,
  onDelete,
}: TransactionTemplateChipsProps) {
  if (templates.length === 0) return null

  return (
    <div className="rounded-3xl bg-white/75 dark:bg-slate-900/75 backdrop-blur-xl border border-white/60 dark:border-white/10 shadow-lg shadow-indigo-500/5 p-4 sm:p-5 space-y-3 transition-colors">
      <div className="flex items-center gap-2">
        <Zap className="w-4 h-4 text-indigo-500" />
        <h3 className="text-xs sm:text-sm font-bold text-[#1E1B4B] dark:text-slate-100">
          Template Cepat
        </h3>
        <span className="text-xs text-[#737373] dark:text-[#A3A3A3]">
          sekali ketuk tercatat hari ini
        </span>
      </div>
      <div className="flex flex-wrap gap-2">
        {templates.map(template => {
          const orphan =
            !walletMap[template.wallet_id] ||
            (template.category_id !== null && !categoryMap[template.category_id])
          return (
            <div
              key={template.id}
              className="flex items-stretch overflow-hidden rounded-2xl border border-indigo-100 dark:border-white/10 bg-indigo-50/70 dark:bg-slate-800/70"
            >
              <button
                type="button"
                onClick={() => onApply(template)}
                className="px-3 py-2 text-left active:scale-95 transition-all cursor-pointer"
                aria-label={`Catat ${template.name} ${formatCurrency(template.amount)}`}
              >
                <span className="block text-xs font-bold text-[#1E1B4B] dark:text-slate-100">
                  {template.name}
                </span>
                <span
                  className={`block text-[11px] font-semibold amount ${
                    template.type === 'income' ? 'text-emerald-600' : 'text-rose-500'
                  }`}
                >
                  {template.type === 'income' ? '+' : '-'}
                  {formatCurrency(template.amount)}
                  {orphan ? ' · perlu diperbaiki' : ''}
                </span>
              </button>
              <button
                type="button"
                onClick={() => onEditAmount(template)}
                className="px-2 text-indigo-500 hover:bg-indigo-100 dark:hover:bg-slate-700 cursor-pointer"
                aria-label={`Ubah nominal ${template.name} sebelum mencatat`}
                title="Ubah nominal dulu"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onDelete(template)}
                className="px-2 text-rose-400 hover:bg-rose-50 dark:hover:bg-slate-700 cursor-pointer"
                aria-label={`Hapus template ${template.name}`}
                title="Hapus template"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}
