import { describe, it, expect, beforeEach } from 'vitest'
import {
  createFocusTimer,
  startFocusTimer,
  pauseFocusTimer,
  resetFocusTimer,
  tickFocusTimer,
  updateFocusSettings,
  remainingAt,
  formatCountdown,
  recordFocusSession,
  focusSessionsToday,
  loadFocusSessions,
} from './focusTimer'

const T0 = 1_700_000_000_000

describe('focusTimer (C14)', () => {
  beforeEach(() => localStorage.clear())

  it('bawaan 25/5 idle dengan sisa penuh', () => {
    const t = createFocusTimer()
    expect(t.phase).toBe('focus')
    expect(t.status).toBe('idle')
    expect(remainingAt(t, T0)).toBe(25 * 60_000)
    expect(formatCountdown(remainingAt(t, T0))).toBe('25:00')
  })

  it('start → berjalan dari cap waktu, jeda membekukan sisa, lanjut meneruskan', () => {
    let t = startFocusTimer(createFocusTimer(), T0)
    expect(t.status).toBe('running')
    // 10 menit berlalu (mis. interval ditangguhkan di latar belakang)
    expect(remainingAt(t, T0 + 10 * 60_000)).toBe(15 * 60_000)

    t = pauseFocusTimer(t, T0 + 10 * 60_000)
    expect(t.status).toBe('paused')
    expect(remainingAt(t, T0 + 60 * 60_000)).toBe(15 * 60_000)

    t = startFocusTimer(t, T0 + 60 * 60_000)
    expect(remainingAt(t, T0 + 65 * 60_000)).toBe(10 * 60_000)
  })

  it('fokus tuntas beralih ke istirahat idle dan menghitung sesi', () => {
    let t = startFocusTimer(createFocusTimer(), T0)
    t = tickFocusTimer(t, T0 + 24 * 60_000)
    expect(t.phase).toBe('focus')
    expect(t.status).toBe('running')

    t = tickFocusTimer(t, T0 + 25 * 60_000)
    expect(t.phase).toBe('break')
    expect(t.status).toBe('idle')
    expect(t.completedSessions).toBe(1)
    expect(remainingAt(t, T0 + 25 * 60_000)).toBe(5 * 60_000)

    // Istirahat tuntas kembali ke fokus tanpa menambah sesi
    t = startFocusTimer(t, T0 + 25 * 60_000)
    t = tickFocusTimer(t, T0 + 30 * 60_000)
    expect(t.phase).toBe('focus')
    expect(t.completedSessions).toBe(1)
    expect(remainingAt(t, T0 + 30 * 60_000)).toBe(25 * 60_000)
  })

  it('ulang mengembalikan sisa penuh fase berjalan; durasi bisa diatur saat tidak berjalan', () => {
    let t = startFocusTimer(createFocusTimer(), T0)
    t = pauseFocusTimer(t, T0 + 5 * 60_000)
    t = resetFocusTimer(t)
    expect(t.status).toBe('idle')
    expect(remainingAt(t, T0)).toBe(25 * 60_000)

    t = updateFocusSettings(t, { focusMinutes: 50, breakMinutes: 10 })
    expect(remainingAt(t, T0)).toBe(50 * 60_000)

    const running = startFocusTimer(t, T0)
    const unchanged = updateFocusSettings(running, { focusMinutes: 15, breakMinutes: 5 })
    expect(unchanged.settings.focusMinutes).toBe(50)
  })

  it('sesi tercatat lokal per pengguna dan terhitung hari ini', () => {
    recordFocusSession('user-1', 'task-1', 25)
    recordFocusSession('user-1', 'task-2', 25)
    recordFocusSession('user-2', 'task-1', 25)
    expect(focusSessionsToday('user-1')).toBe(2)
    expect(focusSessionsToday('user-2')).toBe(1)
    expect(loadFocusSessions('user-1')[0].taskId).toBe('task-1')
  })
})
