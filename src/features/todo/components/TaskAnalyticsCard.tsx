import type { Task } from '@/types'
import { isOverdue } from '@/features/todo/services/taskService'
import { BarChart3, AlertCircle, CheckCircle2 } from 'lucide-react'

interface TaskAnalyticsCardProps {
  tasks: Task[]
}

export function TaskAnalyticsCard({ tasks }: TaskAnalyticsCardProps) {
  const total = tasks.length
  if (total === 0) return null

  const highPriority = tasks.filter(t => t.priority === 'high').length
  const mediumPriority = tasks.filter(t => t.priority === 'medium').length
  const lowPriority = tasks.filter(t => t.priority === 'low').length

  const completed = tasks.filter(t => t.status === 'completed').length
  const inProgress = tasks.filter(t => t.status === 'in_progress').length
  const todo = tasks.filter(t => t.status === 'todo').length
  const overdueCount = tasks.filter(t => isOverdue(t)).length
  const pct = (n: number) => Math.round((n / total) * 100)

  return (
    <div className="rounded-2xl bg-white dark:bg-[#121212] border border-[#E6E6E3] dark:border-[#272727] p-4 sm:p-5 shadow-xs space-y-3.5">
      <div className="flex items-center justify-between pb-2 border-b border-[#E6E6E3] dark:border-[#222222]">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-blue-500/10 text-[#2563EB] dark:text-[#3B82F6] flex items-center justify-center">
            <BarChart3 className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-[#171717] dark:text-[#F5F5F5]">
              Analisis Beban Tugas
            </h3>
            <p className="text-[10px] text-[#666666] dark:text-[#A3A3A3]">
              Jumlah tugas per prioritas (atas) dan proporsi statusnya (bar di bawah), dari total {total} tugas
            </p>
          </div>
        </div>

        {overdueCount > 0 ? (
          <div className="flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-400 text-[10px] font-semibold">
            <AlertCircle className="w-3 h-3" />
            <span>{overdueCount} Terlambat</span>
          </div>
        ) : (
          <div className="flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-400 text-[10px] font-semibold">
            <CheckCircle2 className="w-3 h-3" />
            <span>Tepat Waktu</span>
          </div>
        )}
      </div>

      {/* Priority Metrics Grid */}
      <div className="grid grid-cols-3 gap-2.5 pt-1">
        <div className="p-2.5 sm:p-3 rounded-xl bg-[#F7F7F5] dark:bg-[#181818] border border-[#E6E6E3] dark:border-[#222222] text-center space-y-0.5">
          <span className="text-[10px] font-semibold text-rose-600 dark:text-rose-400 uppercase tracking-wider">
            Tinggi
          </span>
          <p className="text-lg font-bold text-[#171717] dark:text-[#F5F5F5]">
            {highPriority}
          </p>
        </div>

        <div className="p-2.5 sm:p-3 rounded-xl bg-[#F7F7F5] dark:bg-[#181818] border border-[#E6E6E3] dark:border-[#222222] text-center space-y-0.5">
          <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-400 uppercase tracking-wider">
            Sedang
          </span>
          <p className="text-lg font-bold text-[#171717] dark:text-[#F5F5F5]">
            {mediumPriority}
          </p>
        </div>

        <div className="p-2.5 sm:p-3 rounded-xl bg-[#F7F7F5] dark:bg-[#181818] border border-[#E6E6E3] dark:border-[#222222] text-center space-y-0.5">
          <span className="text-[10px] font-semibold text-[#2563EB] dark:text-[#3B82F6] uppercase tracking-wider">
            Rendah
          </span>
          <p className="text-lg font-bold text-[#171717] dark:text-[#F5F5F5]">
            {lowPriority}
          </p>
        </div>
      </div>

      {/* Status Breakdown Bar (#12: legenda berwarna + persentase agar
          tiap segmen tidak tertukar maknanya) */}
      <div className="space-y-1.5 pt-1">
        <p className="text-[11px] font-bold text-[#404040] dark:text-[#E5E5E5]">
          Proporsi status tugas
        </p>
        <div
          className="w-full h-2.5 rounded-full bg-[#E6E6E3] dark:bg-[#222222] flex overflow-hidden"
          role="img"
          aria-label={`Dari ${total} tugas: ${completed} selesai (${pct(completed)}%), ${inProgress} sedang dikerjakan (${pct(inProgress)}%), ${todo} belum dikerjakan (${pct(todo)}%)`}
        >
          {completed > 0 && (
            <div
              className="bg-emerald-500 h-full"
              style={{ width: `${(completed / total) * 100}%` }}
              title={`Selesai: ${completed} dari ${total} tugas (${pct(completed)}%)`}
            />
          )}
          {inProgress > 0 && (
            <div
              className="bg-[#2563EB] h-full"
              style={{ width: `${(inProgress / total) * 100}%` }}
              title={`Sedang dikerjakan: ${inProgress} dari ${total} tugas (${pct(inProgress)}%)`}
            />
          )}
          {todo > 0 && (
            <div
              className="bg-amber-400 h-full"
              style={{ width: `${(todo / total) * 100}%` }}
              title={`Belum dikerjakan: ${todo} dari ${total} tugas (${pct(todo)}%)`}
            />
          )}
        </div>
        <ul className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-semibold text-[#525252] dark:text-[#D4D4D4]">
          <li className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 shrink-0" aria-hidden="true" />
            Selesai: {completed} ({pct(completed)}%)
          </li>
          <li className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#2563EB] shrink-0" aria-hidden="true" />
            Sedang dikerjakan: {inProgress} ({pct(inProgress)}%)
          </li>
          <li className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-amber-400 shrink-0" aria-hidden="true" />
            Belum dikerjakan: {todo} ({pct(todo)}%)
          </li>
        </ul>
        <p className="text-[10px] leading-relaxed text-[#666666] dark:text-[#A3A3A3]">
          Panjang tiap warna pada bar menunjukkan porsi status tersebut dari total {total} tugas — bukan tingkat kesulitan atau prioritasnya.
        </p>
      </div>
    </div>
  )
}
