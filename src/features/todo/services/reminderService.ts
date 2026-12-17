export type NotificationPermission = 'granted' | 'denied' | 'default'

export async function requestPermission(): Promise<NotificationPermission> {
  if (!('Notification' in window)) return 'denied'
  if (Notification.permission === 'granted') return 'granted'
  if (Notification.permission === 'denied') return 'denied'
  const result = await Notification.requestPermission()
  return result
}

export function getPermissionStatus(): NotificationPermission {
  if (!('Notification' in window)) return 'denied'
  return Notification.permission
}

export function showNotification(title: string, options?: NotificationOptions): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return
  if (Notification.permission !== 'granted') return

  // 1. If ServiceWorker is available, prefer registration.showNotification (works in Android Chrome/PWAs without throwing illegal constructor)
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      navigator.serviceWorker.getRegistration().then(reg => {
        if (reg && 'showNotification' in reg) {
          reg.showNotification(title, options).catch(() => {})
        } else {
          tryConstructNotification(title, options)
        }
      }).catch(() => {
        tryConstructNotification(title, options)
      })
      return
    } catch {
      // Fallback
    }
  }

  tryConstructNotification(title, options)
}

function tryConstructNotification(title: string, options?: NotificationOptions): void {
  try {
    // Only construct if browser supports window Notification constructor (desktop Chrome/Firefox/Safari)
    new Notification(title, options)
  } catch {
    // Silently handle "Illegal constructor" error on mobile/Android browsers where new Notification() is forbidden
  }
}

export function isReminderDue(reminderAt: string): boolean {
  return new Date(reminderAt) <= new Date()
}

const activeTimers = new Map<string, ReturnType<typeof setTimeout>>()

// setTimeout overflows above 2^31-1 ms (~24.8 days) and fires immediately.
const MAX_TIMEOUT_MS = 2_147_483_647
const FIRED_KEY = 'worksphere-reminders-fired'

function firedKey(taskId: string, reminderAt: string): string {
  return `${taskId}@${reminderAt}`
}

function loadFired(): Set<string> {
  try {
    const raw = localStorage.getItem(FIRED_KEY)
    return new Set(raw ? (JSON.parse(raw) as string[]) : [])
  } catch {
    return new Set()
  }
}

function markFired(key: string): void {
  try {
    const fired = loadFired()
    fired.add(key)
    // Keep the list bounded; oldest entries drop first.
    localStorage.setItem(FIRED_KEY, JSON.stringify([...fired].slice(-200)))
  } catch {
    // Storage unavailable: in-memory timers still prevent repeats this session.
  }
}

export function scheduleReminder(taskId: string, reminderAt: string, taskTitle: string): void {
  clearReminder(taskId)

  const key = firedKey(taskId, reminderAt)
  if (loadFired().has(key)) return

  const fire = () => {
    markFired(key)
    showNotification('Pengingat Tugas', { body: taskTitle })
    activeTimers.delete(taskId)
  }

  const delay = new Date(reminderAt).getTime() - Date.now()
  if (!Number.isFinite(delay)) return
  if (delay <= 0) {
    fire()
    return
  }

  // Re-arm in chunks so far-future reminders never overflow setTimeout.
  const arm = (remaining: number) => {
    const chunk = Math.min(remaining, MAX_TIMEOUT_MS)
    const timer = setTimeout(() => {
      const left = new Date(reminderAt).getTime() - Date.now()
      if (left > 0) arm(left)
      else fire()
    }, chunk)
    activeTimers.set(taskId, timer)
  }
  arm(delay)
}

export function clearReminder(taskId: string): void {
  const timer = activeTimers.get(taskId)
  if (timer) {
    clearTimeout(timer)
    activeTimers.delete(taskId)
  }
}

export function clearAllReminders(): void {
  activeTimers.forEach(timer => clearTimeout(timer))
  activeTimers.clear()
}
