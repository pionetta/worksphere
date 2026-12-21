import { db } from '@/lib/db'
import { NOTIFICATIONS_CHANGED_EVENT } from '@/lib/appNotifications'
import { getNotificationPermission, sendPushNotification } from '@/lib/notifications'
import { todayLocalISO, dueDeadline } from '@/utils/date'

/**
 * C13 — Pengingat absensi & tugas pada jam pilihan pengguna.
 * Tanpa server push: pengingat diperiksa saat aplikasi terbuka
 * (sekali saat dibuka, lalu tiap menit) dan disampaikan sebagai
 * notifikasi dalam aplikasi, ditambah notifikasi peramban bila
 * izin sudah diberikan. Tiap jenis pengingat menyala paling
 * banyak sekali per hari (watermark tanggal lokal).
 */

export interface ReminderSettings {
  attendanceEnabled: boolean
  attendanceTime: string // 'HH:MM' lokal
  taskEnabled: boolean
  taskTime: string // 'HH:MM' lokal
}

export const DEFAULT_REMINDER_SETTINGS: ReminderSettings = {
  attendanceEnabled: false,
  attendanceTime: '07:00',
  taskEnabled: false,
  taskTime: '08:00',
}

export type ReminderKind = 'attendance' | 'task'

const settingsKey = (userId: string) => `worksphere-reminders:${userId}`
const firedKey = (userId: string) => `worksphere-reminders-fired:${userId}`

function validTime(v: unknown, fallback: string): string {
  return typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : fallback
}

export function loadReminderSettings(userId: string): ReminderSettings {
  try {
    const raw = localStorage.getItem(settingsKey(userId))
    if (!raw) return { ...DEFAULT_REMINDER_SETTINGS }
    const parsed = JSON.parse(raw) as Partial<ReminderSettings>
    return {
      attendanceEnabled: parsed.attendanceEnabled === true,
      attendanceTime: validTime(parsed.attendanceTime, DEFAULT_REMINDER_SETTINGS.attendanceTime),
      taskEnabled: parsed.taskEnabled === true,
      taskTime: validTime(parsed.taskTime, DEFAULT_REMINDER_SETTINGS.taskTime),
    }
  } catch {
    return { ...DEFAULT_REMINDER_SETTINGS }
  }
}

export function saveReminderSettings(userId: string, settings: ReminderSettings): void {
  try {
    localStorage.setItem(settingsKey(userId), JSON.stringify(settings))
  } catch {
    // penyimpanan penuh/diblokir: pengaturan sesi ini tetap dipakai pemanggil
  }
}

type FiredMap = Partial<Record<ReminderKind, string>>

function loadFired(userId: string): FiredMap {
  try {
    return JSON.parse(localStorage.getItem(firedKey(userId)) ?? '{}') as FiredMap
  } catch {
    return {}
  }
}

function saveFired(userId: string, fired: FiredMap): void {
  try {
    localStorage.setItem(firedKey(userId), JSON.stringify(fired))
  } catch {
    // abaikan
  }
}

/** Jenis pengingat yang jatuh tempo pada `now` dan belum menyala hari ini. */
export function dueReminders(
  settings: ReminderSettings,
  fired: FiredMap,
  now: Date
): ReminderKind[] {
  const today = todayLocalISO(now)
  const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
  const due: ReminderKind[] = []
  if (settings.attendanceEnabled && hhmm >= settings.attendanceTime && fired.attendance !== today) {
    due.push('attendance')
  }
  if (settings.taskEnabled && hhmm >= settings.taskTime && fired.task !== today) {
    due.push('task')
  }
  return due
}

async function countDueTasks(userId: string, now: Date): Promise<number> {
  const endOfToday = new Date(now)
  endOfToday.setHours(23, 59, 59, 999)
  const tasks = await db.tasks.toArray().catch(() => [])
  return tasks.filter(
    t =>
      !t.deleted_at &&
      t.status !== 'completed' &&
      t.status !== 'cancelled' &&
      (t.user_id === userId || t.assignee_id === userId) &&
      t.due_date &&
      dueDeadline(t.due_date).getTime() <= endOfToday.getTime()
  ).length
}

/**
 * Periksa dan nyalakan pengingat yang jatuh tempo. Mengembalikan
 * jenis yang benar-benar menyala. Pengingat tugas hanya menyala
 * bila ada tugas jatuh tempo/terlambat; bila belum ada, watermark
 * tidak ditulis agar bisa menyala kemudian di hari yang sama.
 */
export async function runDueReminders(
  userId: string,
  now: Date = new Date()
): Promise<ReminderKind[]> {
  if (!userId) return []
  const settings = loadReminderSettings(userId)
  const fired = loadFired(userId)
  const due = dueReminders(settings, fired, now)
  if (due.length === 0) return []

  const today = todayLocalISO(now)
  const firedNow: ReminderKind[] = []

  for (const kind of due) {
    let title: string
    let body: string
    let href: string
    if (kind === 'attendance') {
      title = 'Pengingat presensi'
      body = 'Jangan lupa mencatat absensi hari ini.'
      href = '/app/attendance'
    } else {
      const count = await countDueTasks(userId, now)
      if (count === 0) continue
      title = 'Pengingat tugas'
      body = `${count} tugas jatuh tempo hari ini atau terlambat.`
      href = '/app/todo'
    }

    await db.notifications.put({
      id: `reminder:${kind}:${today}`,
      user_id: userId,
      kind: 'reminder',
      entity_id: kind,
      title,
      body,
      href,
      is_read: false,
      created_at: now.toISOString(),
    })
    fired[kind] = today
    firedNow.push(kind)

    // Notifikasi peramban hanya bila izin sudah diberikan;
    // jangan pernah meminta izin dari penjadwal.
    if (getNotificationPermission() === 'granted') {
      await sendPushNotification(title, { body, tag: `worksphere-reminder-${kind}-${today}` }).catch(
        () => false
      )
    }
  }

  if (firedNow.length > 0) {
    saveFired(userId, fired)
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(NOTIFICATIONS_CHANGED_EVENT))
    }
  }
  return firedNow
}

/** Jalankan pemeriksaan sekarang dan tiap menit. Kembalikan fungsi berhenti. */
export function startReminderScheduler(userId: string): () => void {
  if (!userId) return () => {}
  const tick = () => {
    void runDueReminders(userId).catch(() => [])
  }
  tick()
  const timer = setInterval(tick, 60_000)
  return () => clearInterval(timer)
}
