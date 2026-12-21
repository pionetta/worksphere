import { useEffect, useState, type ReactNode } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '@/lib/authCore'
import type { Theme } from '@/hooks/useTheme'
import { useSyncStatus } from '@/hooks/useSyncStatus'
import { useNetworkStatus } from '@/hooks/useNetworkStatus'
import { AppHeader } from './AppHeader'
import { BottomNavigation, SidebarNavigation } from './Navigation'
import { OfflineBanner } from './SyncIndicator'
import { DemoBanner } from './DemoBanner'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { ProfileModal } from '@/components/profile/ProfileModal'
import { startReminderScheduler } from '@/lib/reminders'

interface AppLayoutProps {
  theme: Theme
  onThemeChange: (theme: Theme) => void
  title: string
  subtitle?: string
  headerActions?: ReactNode
}

export function AppLayout({
  theme,
  onThemeChange,
  title,
  subtitle,
  headerActions,
}: AppLayoutProps) {
  const location = useLocation()
  const navigate = useNavigate()
  const { user, signOut, isActive } = useAuth()
  // Bug #14: akun tertangguh dikunci RLS di server; jangan jalankan
  // sinkronisasi/pull/realtime data agar tidak muncul toast gagal
  // berulang di belakang layar tertangguh. Realtime profil di
  // AuthProvider tetap hidup untuk mendeteksi pengaktifan kembali.
  const sync = useSyncStatus(isActive ? (user?.id ?? null) : null)
  const network = useNetworkStatus()
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false)

  // C13: periksa pengingat absensi/tugas saat aplikasi terbuka.
  useEffect(() => {
    if (!user?.id || !isActive) return
    return startReminderScheduler(user.id)
  }, [user?.id, isActive])
  const [showProfileModal, setShowProfileModal] = useState(false)

  const handleLogout = async () => {
    await signOut()
    setShowLogoutConfirm(false)
    navigate('/', { replace: true })
  }

  const isDashboard = location.pathname === '/app' || location.pathname === '/app/'

  return (
    <div className="relative flex h-dvh overflow-hidden bg-[#F0F3F8] dark:bg-[#1E232D] transition-colors duration-200">
      {/* Desktop sidebar */}
      <SidebarNavigation
        user={user}
        onOpenProfile={() => setShowProfileModal(true)}
        onLogout={() => setShowLogoutConfirm(true)}
      />

      <div
        className="relative z-10 flex flex-col flex-1 min-w-0 transition-colors duration-200"
      >
        {/* Label mode demo (C16) */}
        <DemoBanner user={user} />

        {/* Offline banner */}
        <OfflineBanner isOnline={network === 'online'} />

        {/* Header */}
        <AppHeader
          title={title}
          subtitle={subtitle}
          theme={theme}
          onThemeChange={onThemeChange}
          user={user}
          isDashboard={isDashboard}
          onOpenProfile={() => setShowProfileModal(true)}
          onLogout={() => setShowLogoutConfirm(true)}
          syncStatus={sync.status}
          networkStatus={network}
          pendingCount={sync.pendingCount}
          lastSyncTime={sync.lastSyncTime}
          onRetrySync={sync.retry}
          actions={headerActions}
        />

        {/* Main content area — renders child route via Outlet with page fade-in animation */}
        <main
          key={location.pathname}
          className="flex-1 overflow-y-auto px-4 pt-4 pb-28 md:pb-4 animate-fade-in"
        >
          <Outlet />
        </main>

        {/* Mobile bottom navigation */}
        <BottomNavigation />
      </div>

      <ProfileModal open={showProfileModal} onClose={() => setShowProfileModal(false)} />

      <ConfirmDialog
        open={showLogoutConfirm}
        onClose={() => setShowLogoutConfirm(false)}
        onConfirm={handleLogout}
        title="Keluar dari Akun"
        message="Apakah Anda yakin ingin keluar dari akun Worksphere?"
        confirmLabel="Keluar"
        variant="danger"
      />
    </div>
  )
}
