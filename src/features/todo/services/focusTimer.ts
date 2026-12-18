import { todayLocalISO } from '@/utils/date'

/**
 * C14 — Mode fokus tugas dengan timer Pomodoro.
 *
 * Timer dihitung dari cap waktu (endsAt), bukan hitungan detik
 * berjalan, sehingga tetap akurat walau peramban ponsel
 * menangguhkan interval di latar belakang. Sesi fokus yang
 * selesai dicatat lokal per pengguna (localStorage), tanpa server.
 */

export type FocusPhase = 'focus' | 'break'
export type FocusStatus = 'idle' | 'running' | 'paused'

export interface FocusSettings {
  focusMinutes: number
  breakMinutes: number
}

export const DEFAULT_FOCUS_SETTINGS: FocusSettings = {
  focusMinutes: 25,
  breakMinutes: 5,
}

export interface FocusTimer {
  phase: FocusPhase
  status: FocusStatus
  settings: FocusSettings
  /** Sisa waktu saat idle/paused, dalam milidetik. */
  remainingMs: number
  /** Cap waktu selesai saat running; null selain itu. */
  endsAt: number | null
  /** Jumlah sesi fokus yang sudah tuntas dalam tampilan ini. */
  completedSessions: number
}

const MIN_MINUTES = 1
const MAX_MINUTES = 180

export function clampMinutes(value: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback
  return Math.min(MAX_MINUTES, Math.max(MIN_MINUTES, Math.round(value)))
}

export function phaseDurationMs(settings: FocusSettings, phase: FocusPhase): number {
  const minutes = phase === 'focus' ? settings.focusMinutes : settings.breakMinutes
  return clampMinutes(minutes, phase === 'focus' ? 25 : 5) * 60_000
}

export function createFocusTimer(settings: FocusSettings = DEFAULT_FOCUS_SETTINGS): FocusTimer {
  const clean: FocusSettings = {
    focusMinutes: clampMinutes(settings.focusMinutes, DEFAULT_FOCUS_SETTINGS.focusMinutes),
    breakMinutes: clampMinutes(settings.breakMinutes, DEFAULT_FOCUS_SETTINGS.breakMinutes),
  }
  return {
    phase: 'focus',
    status: 'idle',
    settings: clean,
    remainingMs: phaseDurationMs(clean, 'focus'),
    endsAt: null,
    completedSessions: 0,
  }
}

/** Sisa waktu sebenarnya pada saat `now`, dari cap waktu bila berjalan. */
export function remainingAt(timer: FocusTimer, now: number): number {
  if (timer.status === 'running' && timer.endsAt !== null) {
    return Math.max(0, timer.endsAt - now)
  }
  return Math.max(0, timer.remainingMs)
}

export function startFocusTimer(timer: FocusTimer, now: number): FocusTimer {
  if (timer.status === 'running') return timer
  const remaining = remainingAt(timer, now)
  const effective = remaining > 0 ? remaining : phaseDurationMs(timer.settings, timer.phase)
  return { ...timer, status: 'running', remainingMs: effective, endsAt: now + effective }
}

export function pauseFocusTimer(timer: FocusTimer, now: number): FocusTimer {
  if (timer.status !== 'running') return timer
  return { ...timer, status: 'paused', remainingMs: remainingAt(timer, now), endsAt: null }
}

export function resetFocusTimer(timer: FocusTimer): FocusTimer {
  return {
    ...timer,
    status: 'idle',
    remainingMs: phaseDurationMs(timer.settings, timer.phase),
    endsAt: null,
  }
}

/**
 * Periksa apakah fase berjalan sudah tuntas pada `now`.
 * Bila tuntas: fase berganti (fokus → istirahat → fokus),
 * status kembali idle menunggu dimulai, dan sesi fokus yang
 * tuntas dihitung. Mengembalikan timer yang sama bila belum tuntas.
 */
export function tickFocusTimer(timer: FocusTimer, now: number): FocusTimer {
  if (timer.status !== 'running' || remainingAt(timer, now) > 0) return timer
  const nextPhase: FocusPhase = timer.phase === 'focus' ? 'break' : 'focus'
  return {
    ...timer,
    phase: nextPhase,
    status: 'idle',
    remainingMs: phaseDurationMs(timer.settings, nextPhase),
    endsAt: null,
    completedSessions: timer.completedSessions + (timer.phase === 'focus' ? 1 : 0),
  }
}

/** Ubah durasi; hanya berlaku saat timer tidak berjalan. */
export function updateFocusSettings(timer: FocusTimer, settings: FocusSettings): FocusTimer {
  if (timer.status === 'running') return timer
  const clean: FocusSettings = {
    focusMinutes: clampMinutes(settings.focusMinutes, timer.settings.focusMinutes),
    breakMinutes: clampMinutes(settings.breakMinutes, timer.settings.breakMinutes),
  }
  return {
    ...timer,
    settings: clean,
    status: 'idle',
    remainingMs: phaseDurationMs(clean, timer.phase),
    endsAt: null,
  }
}

export function formatCountdown(ms: number): string {
  const totalSeconds = Math.ceil(Math.max(0, ms) / 1000)
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

// ── Catatan sesi lokal ──────────────────────────────────────────────

export interface FocusSessionRecord {
  taskId: string
  minutes: number
  date: string // tanggal lokal YYYY-MM-DD
  finishedAt: string // ISO
}

const sessionsKey = (userId: string) => `worksphere-focus-sessions:${userId}`
const MAX_STORED_SESSIONS = 500

export function loadFocusSessions(userId: string): FocusSessionRecord[] {
  try {
    const raw = localStorage.getItem(sessionsKey(userId))
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (s): s is FocusSessionRecord =>
        !!s &&
        typeof s === 'object' &&
        typeof (s as FocusSessionRecord).taskId === 'string' &&
        typeof (s as FocusSessionRecord).minutes === 'number' &&
        typeof (s as FocusSessionRecord).date === 'string'
    )
  } catch {
    return []
  }
}

export function recordFocusSession(
  userId: string,
  taskId: string,
  minutes: number,
  now: Date = new Date()
): FocusSessionRecord[] {
  const record: FocusSessionRecord = {
    taskId,
    minutes: clampMinutes(minutes, DEFAULT_FOCUS_SETTINGS.focusMinutes),
    date: todayLocalISO(now),
    finishedAt: now.toISOString(),
  }
  const sessions = [...loadFocusSessions(userId), record].slice(-MAX_STORED_SESSIONS)
  try {
    localStorage.setItem(sessionsKey(userId), JSON.stringify(sessions))
  } catch {
    // Penyimpanan penuh/diblokir: sesi tetap dihitung di tampilan.
  }
  return sessions
}

export function focusSessionsToday(userId: string, now: Date = new Date()): number {
  const today = todayLocalISO(now)
  return loadFocusSessions(userId).filter(s => s.date === today).length
}
