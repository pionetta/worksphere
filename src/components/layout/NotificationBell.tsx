import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, CheckCheck } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { AppNotification } from '@/types'
import {
  listAppNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  syncAppNotifications,
  NOTIFICATIONS_CHANGED_EVENT,
} from '@/lib/appNotifications'

export interface NotificationBellProps {
  userId?: string | null
  userEmail?: string | null
  /** Test seam: render with fixed items instead of reading Dexie. */
  initialItems?: AppNotification[]
  onNavigate?: (href: string) => void
}

export function NotificationBell({
  userId,
  userEmail,
  initialItems,
  onNavigate,
}: NotificationBellProps) {
  const navigate = useNavigate()
  const [items, setItems] = useState<AppNotification[]>(initialItems ?? [])
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  const refresh = useCallback(async () => {
    if (!userId || initialItems) return
    const rows = await syncAppNotifications(userId, userEmail).catch(() =>
      listAppNotifications(userId).catch(() => [])
    )
    setItems(rows)
  }, [userId, userEmail, initialItems])

  useEffect(() => {
    void refresh()
    const onChanged = () => {
      if (!userId || initialItems) return
      void listAppNotifications(userId).then(setItems).catch(() => {})
    }
    const onSynced = () => void refresh()
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, onChanged)
    window.addEventListener('worksphere-data-synced', onSynced)
    return () => {
      window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, onChanged)
      window.removeEventListener('worksphere-data-synced', onSynced)
    }
  }, [refresh, userId, initialItems])

  useEffect(() => {
    if (!open) return
    const onClick = (e: MouseEvent | TouchEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    document.addEventListener('touchstart', onClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onClick)
      document.removeEventListener('touchstart', onClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const unread = items.filter(i => !i.is_read).length

  const handleItem = async (item: AppNotification) => {
    setItems(prev => prev.map(i => (i.id === item.id ? { ...i, is_read: true } : i)))
    if (!initialItems) await markNotificationRead(item.id).catch(() => {})
    setOpen(false)
    if (onNavigate) onNavigate(item.href)
    else navigate(item.href)
  }

  const handleMarkAll = async () => {
    setItems(prev => prev.map(i => ({ ...i, is_read: true })))
    if (userId && !initialItems) await markAllNotificationsRead(userId).catch(() => {})
  }

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen(prev => !prev)}
        className="relative w-9 h-9 rounded-full bg-[#F0F3F8] dark:bg-[#1E232D] border border-white/70 dark:border-white/10 shadow-[-3px_-3px_6px_rgba(255,255,255,0.9),3px_3px_6px_rgba(163,177,198,0.35)] dark:shadow-[-2px_-2px_5px_rgba(255,255,255,0.03),2px_2px_5px_rgba(0,0,0,0.4)] flex items-center justify-center text-slate-700 dark:text-slate-200 hover:scale-105 active:scale-95 transition-all cursor-pointer"
        aria-label={unread > 0 ? `Notifikasi, ${unread} belum dibaca` : 'Notifikasi'}
        aria-expanded={open}
        title="Notifikasi"
      >
        <Bell className="w-4 h-4" />
        {unread > 0 && (
          <span
            data-testid="notification-badge"
            className="absolute -top-1 -right-1 min-w-4 h-4 px-0.5 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center ring-2 ring-white dark:ring-slate-900"
          >
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute top-12 right-0 z-50 w-72 max-w-[85vw] rounded-2xl bg-[#F0F3F8] dark:bg-[#1E232D] border border-white/70 dark:border-white/10 shadow-[-8px_-8px_16px_rgba(255,255,255,0.9),8px_8px_16px_rgba(163,177,198,0.35)] dark:shadow-[-6px_-6px_14px_rgba(255,255,255,0.03),6px_6px_14px_rgba(0,0,0,0.5)] p-2 animate-in fade-in zoom-in-95 duration-150">
          <div className="flex items-center justify-between px-2 py-1.5">
            <p className="text-xs font-bold text-slate-800 dark:text-slate-100">Notifikasi</p>
            {unread > 0 && (
              <button
                type="button"
                onClick={handleMarkAll}
                className="flex items-center gap-1 text-[10px] font-semibold text-indigo-600 dark:text-indigo-400 cursor-pointer"
              >
                <CheckCheck className="w-3 h-3" /> Tandai semua dibaca
              </button>
            )}
          </div>
          {items.length === 0 ? (
            <p className="px-2 py-4 text-center text-xs text-slate-500 dark:text-slate-400">
              Tidak ada notifikasi
            </p>
          ) : (
            <ul className="max-h-80 overflow-y-auto">
              {items.map(item => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => void handleItem(item)}
                    className={cn(
                      'w-full text-left px-2.5 py-2 rounded-xl transition-colors cursor-pointer hover:bg-white/60 dark:hover:bg-slate-800/60',
                      !item.is_read && 'bg-indigo-500/5'
                    )}
                  >
                    <span className="flex items-center gap-1.5">
                      {!item.is_read && (
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" aria-hidden="true" />
                      )}
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                        {item.title}
                      </span>
                    </span>
                    <span className="block mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {item.body}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
