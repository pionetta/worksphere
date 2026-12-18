import { Link } from 'react-router-dom'
import { Wallet, ListTodo, UserCheck, Flame } from 'lucide-react'
import { formatAmount } from '@/utils/currency'

export interface TodaySummaryProps {
  totalBalance: number
  showBalance: boolean
  tasksDueToday: number
  tasksOverdue: number
  attendancePresent: number
  attendanceTotal: number
  attendanceUnrecorded: number
  habitsDone: number
  habitsTotal: number
  canAccessFinance: boolean
  canAccessTodo: boolean
  canAccessAttendance: boolean
}

const tileClass =
  'flex flex-col gap-1 rounded-2xl p-3 bg-[#F0F3F8] dark:bg-[#1E232D] border border-white/60 dark:border-white/10 shadow-[-3px_-3px_6px_rgba(255,255,255,0.8),3px_3px_6px_rgba(163,177,198,0.2)] dark:shadow-[-2px_-2px_5px_rgba(255,255,255,0.02),2px_2px_5px_rgba(0,0,0,0.4)] transition-all active:scale-[0.98]'
const labelClass = 'flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400'
const valueClass = 'text-lg font-bold tracking-tight text-slate-800 dark:text-slate-100 tabular-nums'
const subClass = 'text-[11px] text-slate-500 dark:text-slate-400 tabular-nums'

export function TodaySummaryCard(props: TodaySummaryProps) {
  const {
    totalBalance, showBalance, tasksDueToday, tasksOverdue,
    attendancePresent, attendanceTotal, attendanceUnrecorded,
    habitsDone, habitsTotal, canAccessFinance, canAccessTodo, canAccessAttendance,
  } = props

  return (
    <section
      aria-label="Ringkasan hari ini"
      className="col-span-2 bg-[#F0F3F8] dark:bg-[#1E232D] rounded-[24px] p-4 sm:p-5 border border-white/70 dark:border-white/10 shadow-[-8px_-8px_16px_rgba(255,255,255,0.9),8px_8px_16px_rgba(163,177,198,0.35)] dark:shadow-[-6px_-6px_14px_rgba(255,255,255,0.03),6px_6px_14px_rgba(0,0,0,0.5)]"
    >
      <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 mb-3">Hari Ini</h3>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        {canAccessFinance && (
          <Link to="/app/finance" className={tileClass} aria-label="Total saldo, buka keuangan">
            <span className={labelClass}><Wallet className="w-3.5 h-3.5 text-blue-500" />Total Saldo</span>
            <span className={valueClass}>{showBalance ? `Rp ${formatAmount(totalBalance)}` : 'Rp ••••••'}</span>
            <span className={subClass}>Semua dompet</span>
          </Link>
        )}
        {canAccessTodo && (
          <Link to="/app/todo" className={tileClass} aria-label="Tugas jatuh tempo, buka to-do">
            <span className={labelClass}><ListTodo className="w-3.5 h-3.5 text-indigo-500" />Tugas</span>
            <span className={valueClass}>{tasksDueToday} hari ini</span>
            <span className={subClass}>
              {tasksOverdue > 0 ? `${tasksOverdue} terlambat` : 'Tidak ada yang terlambat'}
            </span>
          </Link>
        )}
        {canAccessAttendance && (
          <Link to="/app/attendance" className={tileClass} aria-label="Absensi hari ini, buka absensi">
            <span className={labelClass}><UserCheck className="w-3.5 h-3.5 text-emerald-500" />Absensi</span>
            <span className={valueClass}>{attendancePresent}/{attendanceTotal} hadir</span>
            <span className={subClass}>
              {attendanceTotal === 0
                ? 'Belum ada anggota'
                : attendanceUnrecorded > 0
                  ? `${attendanceUnrecorded} belum tercatat`
                  : 'Semua tercatat'}
            </span>
          </Link>
        )}
        {canAccessTodo && (
          <Link to="/app/todo" className={tileClass} aria-label="Kebiasaan hari ini, buka to-do">
            <span className={labelClass}><Flame className="w-3.5 h-3.5 text-amber-500" />Kebiasaan</span>
            <span className={valueClass}>{habitsDone}/{habitsTotal} selesai</span>
            <span className={subClass}>
              {habitsTotal === 0 ? 'Belum ada kebiasaan' : habitsDone >= habitsTotal ? 'Semua beres' : `${habitsTotal - habitsDone} lagi hari ini`}
            </span>
          </Link>
        )}
      </div>
    </section>
  )
}
