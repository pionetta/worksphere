import { useEffect, useRef, useState } from 'react'
import { CheckCircle2, Coffee, Pause, Play, RotateCcw, X, Zap } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { PriorityBadge } from '@/features/todo/components/PriorityBadge'
import {
  createFocusTimer,
  focusSessionsToday,
  formatCountdown,
  pauseFocusTimer,
  phaseDurationMs,
  recordFocusSession,
  remainingAt,
  resetFocusTimer,
  startFocusTimer,
  tickFocusTimer,
  updateFocusSettings,
  type FocusTimer,
} from '@/features/todo/services/focusTimer'
import { cn } from '@/lib/utils'
import type { Task } from '@/types'

interface FocusModeProps {
  task: Task
  userId: string
  onExit: () => void
  onComplete: (task: Task) => void | Promise<void>
}

const FOCUS_PRESETS = [15, 25, 50]
const BREAK_PRESETS = [5, 10, 15]

/**
 * C14 — Mode fokus: satu tugas layar penuh dengan timer Pomodoro
 * (bawaan 25/5, bisa diatur). Sisa waktu dihitung dari cap waktu
 * sehingga akurat walau interval ditangguhkan peramban.
 */
export function FocusMode({ task, userId, onExit, onComplete }: FocusModeProps) {
  const [timer, setTimer] = useState<FocusTimer>(() => createFocusTimer())
  const [now, setNow] = useState(() => Date.now())
  const [sessionsToday, setSessionsToday] = useState(() => focusSessionsToday(userId))
  const [completing, setCompleting] = useState(false)
  const timerRef = useRef(timer)
  timerRef.current = timer

  // Detak tampilan + periksa ketuntasan fase dari cap waktu.
  useEffect(() => {
    if (timer.status !== 'running') return
    const id = window.setInterval(() => {
      const current = Date.now()
      setNow(current)
      const before = timerRef.current
      const after = tickFocusTimer(before, current)
      if (after !== before) {
        setTimer(after)
        if (before.phase === 'focus') {
          recordFocusSession(userId, task.id, before.settings.focusMinutes)
          setSessionsToday(focusSessionsToday(userId))
        }
      }
    }, 250)
    return () => window.clearInterval(id)
  }, [timer.status, task.id, userId])

  // Keluar dengan tombol Escape.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onExit()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onExit])

  const remaining = remainingAt(timer, now)
  const total = phaseDurationMs(timer.settings, timer.phase)
  const progress = total > 0 ? Math.min(100, Math.max(0, (1 - remaining / total) * 100)) : 0
  const isFocus = timer.phase === 'focus'

  const handleComplete = async () => {
    if (completing) return
    setCompleting(true)
    try {
      await onComplete(task)
    } finally {
      setCompleting(false)
    }
  }

  const presetRow = (
    label: string,
    presets: number[],
    value: number,
    apply: (minutes: number) => void
  ) => (
    <div className="flex items-center gap-2">
      <span className="text-xs font-medium text-gray-500 dark:text-gray-400 w-20">{label}</span>
      {presets.map(minutes => (
        <button
          key={minutes}
          type="button"
          disabled={timer.status === 'running'}
          onClick={() => apply(minutes)}
          aria-pressed={value === minutes}
          className={cn(
            'px-3 py-1.5 rounded-xl text-sm font-semibold border transition-colors disabled:opacity-40 cursor-pointer',
            value === minutes
              ? 'bg-indigo-600 text-white border-indigo-600'
              : 'bg-white dark:bg-[#1C1C1C] text-gray-700 dark:text-gray-300 border-[#E6E6E3] dark:border-[#383838]'
          )}
        >
          {minutes} mnt
        </button>
      ))}
    </div>
  )

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Mode fokus: ${task.title}`}
      className="fixed inset-0 z-50 flex flex-col bg-[#F7F7F5] dark:bg-[#0A0A0A] overflow-y-auto"
    >
      <div className="flex items-center justify-between px-4 sm:px-8 py-4">
        <span
          className={cn(
            'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border',
            isFocus
              ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20'
              : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
          )}
        >
          {isFocus ? <Zap className="w-3.5 h-3.5" /> : <Coffee className="w-3.5 h-3.5" />}
          {isFocus ? 'Fokus' : 'Istirahat'}
        </span>
        <button
          type="button"
          onClick={onExit}
          aria-label="Keluar dari mode fokus"
          className="p-2 rounded-xl text-gray-500 dark:text-gray-400 hover:bg-gray-200/60 dark:hover:bg-gray-800 cursor-pointer"
        >
          <X className="w-6 h-6" />
        </button>
      </div>

      <div className="flex-1 flex flex-col items-center justify-center px-4 pb-10 w-full max-w-xl mx-auto text-center">
        <div className="flex items-center gap-2 flex-wrap justify-center">
          <PriorityBadge priority={task.priority} />
          {task.category && (
            <span className="text-xs text-[#666666] dark:text-[#A3A3A3] bg-[#F1F1EF] dark:bg-[#1C1C1C] border border-[#E6E6E3] dark:border-[#272727] px-2 py-0.5 rounded-md font-medium">
              {task.category}
            </span>
          )}
        </div>
        <h2 className="mt-3 text-2xl sm:text-3xl font-bold text-[#171717] dark:text-[#F5F5F5] break-words">
          {task.title}
        </h2>
        {task.description && (
          <p className="mt-2 text-sm text-gray-500 dark:text-gray-400 whitespace-pre-wrap break-words">
            {task.description}
          </p>
        )}

        <p
          role="timer"
          aria-label={`Sisa waktu ${formatCountdown(remaining)}`}
          className="mt-8 text-7xl sm:text-8xl font-bold tabular-nums tracking-tight text-[#171717] dark:text-[#F5F5F5]"
        >
          {formatCountdown(remaining)}
        </p>

        <div
          className="mt-6 w-full h-2 rounded-full bg-gray-200 dark:bg-gray-800 overflow-hidden"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress)}
          aria-label="Kemajuan sesi"
        >
          <div
            className={cn(
              'h-full rounded-full transition-[width] duration-300',
              isFocus ? 'bg-indigo-600' : 'bg-emerald-500'
            )}
            style={{ width: `${progress}%` }}
          />
        </div>

        <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">
          Sesi fokus tuntas hari ini: {sessionsToday}
          {timer.completedSessions > 0 && ` · ${timer.completedSessions} di tampilan ini`}
        </p>

        <div className="mt-8 flex items-center gap-3 flex-wrap justify-center">
          {timer.status === 'running' ? (
            <Button onClick={() => setTimer(t => pauseFocusTimer(t, Date.now()))}>
              <Pause className="w-4 h-4 mr-2" /> Jeda
            </Button>
          ) : (
            <Button
              onClick={() => {
                setNow(Date.now())
                setTimer(t => startFocusTimer(t, Date.now()))
              }}
            >
              <Play className="w-4 h-4 mr-2" />
              {timer.status === 'paused' ? 'Lanjut' : isFocus ? 'Mulai Fokus' : 'Mulai Istirahat'}
            </Button>
          )}
          <Button variant="secondary" onClick={() => setTimer(t => resetFocusTimer(t))}>
            <RotateCcw className="w-4 h-4 mr-2" /> Ulang
          </Button>
          <Button variant="secondary" onClick={handleComplete} disabled={completing}>
            <CheckCircle2 className="w-4 h-4 mr-2 text-emerald-500" />
            {completing ? 'Menyimpan…' : 'Tandai Selesai'}
          </Button>
        </div>

        <div className="mt-10 space-y-3">
          {presetRow('Fokus', FOCUS_PRESETS, timer.settings.focusMinutes, minutes =>
            setTimer(t => updateFocusSettings(t, { ...t.settings, focusMinutes: minutes }))
          )}
          {presetRow('Istirahat', BREAK_PRESETS, timer.settings.breakMinutes, minutes =>
            setTimer(t => updateFocusSettings(t, { ...t.settings, breakMinutes: minutes }))
          )}
        </div>
      </div>
    </div>
  )
}
