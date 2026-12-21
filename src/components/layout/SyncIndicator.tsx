import { useState } from 'react'
import { cn } from '@/utils/cn'
import { WifiOff, RefreshCw, CheckCircle2, AlertTriangle, Clock } from 'lucide-react'
import type { SyncStatus } from '@/hooks/useSyncStatus'
import type { NetworkStatus } from '@/lib/sync/networkDetector'
import { formatDistanceToNow } from 'date-fns'
import { id } from 'date-fns/locale'

interface SyncIndicatorProps {
  syncStatus: SyncStatus
  networkStatus: NetworkStatus
  pendingCount: number
  lastSyncTime?: Date | null
  onRetry?: () => void
  className?: string
}

export function SyncIndicator({
  syncStatus,
  networkStatus,
  pendingCount,
  lastSyncTime,
  onRetry,
  className,
}: SyncIndicatorProps) {
  const [showDetail, setShowDetail] = useState(false)
  const timeAgo = lastSyncTime
    ? formatDistanceToNow(lastSyncTime, { addSuffix: true, locale: id })
    : ''

  const offline = networkStatus === 'offline' || syncStatus === 'offline'
  const label = offline
    ? 'Menunggu jaringan'
    : syncStatus === 'syncing'
      ? 'Menyinkronkan…'
      : syncStatus === 'error'
        ? 'Gagal sinkron'
        : syncStatus === 'pending' || pendingCount > 0
          ? `${pendingCount} menunggu sinkron`
          : timeAgo
            ? `Tersinkron · ${timeAgo}`
            : 'Tersinkron'

  const icon = offline ? (
    <WifiOff className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
  ) : syncStatus === 'syncing' ? (
    <RefreshCw className="w-3.5 h-3.5 shrink-0 animate-spin text-primary-500" />
  ) : syncStatus === 'error' ? (
    <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-danger" />
  ) : syncStatus === 'pending' || pendingCount > 0 ? (
    <Clock className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
  ) : (
    <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-success" />
  )

  return (
    <div className={cn('relative', className)}>
      <button
        type="button"
        onClick={() => setShowDetail(prev => !prev)}
        aria-expanded={showDetail}
        aria-label={`Status sinkronisasi: ${label}. Ketuk untuk detail.`}
        className="flex min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 max-w-[11rem] items-center justify-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-white/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 dark:text-slate-300 dark:hover:bg-slate-800/60 sm:max-w-none"
      >
        {icon}
        <span role="status" aria-live="polite" className="hidden truncate sm:inline">
          {label}
        </span>
      </button>
      {showDetail && (
        <div
          role="dialog"
          aria-label="Detail sinkronisasi"
          className="absolute right-0 top-full z-50 mt-2 w-60 rounded-2xl border border-white/70 bg-[#F0F3F8] p-3 text-xs text-slate-700 shadow-[-8px_-8px_16px_rgba(255,255,255,0.9),8px_8px_16px_rgba(163,177,198,0.35)] dark:border-white/10 dark:bg-[#1E232D] dark:text-slate-200 dark:shadow-[-6px_-6px_14px_rgba(255,255,255,0.03),6px_6px_14px_rgba(0,0,0,0.5)]"
        >
          <p className="font-semibold">{label}</p>
          <p className="mt-1.5 text-slate-500 dark:text-slate-400">
            {pendingCount > 0
              ? `${pendingCount} perubahan menunggu dikirim ke server.`
              : 'Tidak ada perubahan yang menunggu.'}
          </p>
          <p className="mt-1 text-slate-500 dark:text-slate-400">
            {timeAgo ? `Terakhir tersinkron ${timeAgo}.` : 'Belum ada sinkronisasi tercatat.'}
          </p>
          {syncStatus === 'error' && onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="mt-2.5 rounded-lg bg-indigo-600 px-3 py-1.5 font-semibold text-white hover:bg-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
            >
              Coba lagi
            </button>
          )}
        </div>
      )}
    </div>
  )
}

// Offline banner for full-width notification
interface OfflineBannerProps {
  isOnline: boolean
}

export function OfflineBanner({ isOnline }: OfflineBannerProps) {
  if (isOnline) return null

  return (
    <div className="bg-warning-light dark:bg-amber-900/30 px-4 py-2 text-center">
      <p className="text-xs text-amber-700 dark:text-amber-400">
        Offline — perubahan akan disinkronkan saat online.
      </p>
    </div>
  )
}
