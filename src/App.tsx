import { Suspense, useEffect } from 'react'
import { BrowserRouter, Routes, Route, Navigate, Link, useLocation } from 'react-router-dom'
import { AuthProvider } from '@/lib/auth'
import { useAuth } from '@/lib/authCore'
import { useTheme } from '@/hooks/useTheme'
import { ProtectedRoute } from '@/components/ProtectedRoute'
import { PermissionGuard, AdminGuard } from '@/components/auth/PermissionGuard'
import { AppLayout } from '@/components/layout/AppLayout'
import { LoginPage } from '@/pages/LoginPage'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { Toaster } from '@/components/ui/sonner'
import { lazyWithRetry } from '@/utils/lazyWithRetry'
import { routeTitle } from '@/utils/routeTitle'

const LandingPage = lazyWithRetry(() => import('@/pages/LandingPage').then(m => ({ default: m.LandingPage })), 'LandingPage')
const DashboardPage = lazyWithRetry(() =>
  import('@/pages/DashboardPage').then(m => ({ default: m.DashboardPage })),
  'DashboardPage'
)
const AttendancePage = lazyWithRetry(() =>
  import('@/pages/AttendancePage').then(m => ({ default: m.AttendancePage })),
  'AttendancePage'
)
const FinancePage = lazyWithRetry(() =>
  import('@/pages/FinancePage').then(m => ({ default: m.FinancePage })),
  'FinancePage'
)
const TodoPage = lazyWithRetry(() => import('@/pages/TodoPage').then(m => ({ default: m.TodoPage })), 'TodoPage')
const AdminPage = lazyWithRetry(() => import('@/pages/AdminPage').then(m => ({ default: m.AdminPage })), 'AdminPage')
const ChangelogPage = lazyWithRetry(
  () => import('@/pages/ChangelogPage').then(m => ({ default: m.ChangelogPage })),
  'ChangelogPage'
)

/**
 * Fallback rute publik (landing/changelog): netral dan selebar tata letak
 * halamannya (max-w-4xl), bukan skeleton dasbor sempit. Kemunculannya
 * ditunda 150ms lewat .animate-fade-in-delayed agar chunk yang cepat
 * termuat tidak sempat berkedip; pada koneksi lambat umpan balik tetap
 * muncul. Latar sama dengan halaman publik agar tidak ada lompatan warna.
 */
export function PublicLoadingScreen() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Memuat halaman"
      data-testid="public-loading"
      className="min-h-dvh bg-[#F7F7F5] dark:bg-[#090909] animate-fade-in-delayed"
    >
      <span className="sr-only">Memuat...</span>
      <div className="max-w-4xl mx-auto w-full px-4 sm:px-6 py-6 sm:py-10 space-y-8 animate-pulse" aria-hidden="true">
        <div className="flex items-center justify-between pb-2">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-gray-300 dark:bg-gray-700/80" />
            <div className="h-5 w-28 rounded-lg bg-gray-200 dark:bg-gray-700/80" />
          </div>
          <div className="h-8 w-20 rounded-xl bg-gray-200 dark:bg-gray-700/80" />
        </div>
        <div className="space-y-3 pt-4">
          <div className="h-9 w-3/4 max-w-xl rounded-xl bg-gray-300 dark:bg-gray-600/80" />
          <div className="h-9 w-1/2 max-w-sm rounded-xl bg-gray-200 dark:bg-gray-700/80" />
          <div className="h-4 w-2/3 max-w-lg rounded-lg bg-gray-200 dark:bg-gray-700/80" />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          {[1, 2, 3].map(i => (
            <div
              key={i}
              className="h-36 rounded-[26px] bg-white/80 dark:bg-gray-800/80 border border-white/80 dark:border-gray-700/50"
            />
          ))}
        </div>
      </div>
    </div>
  )
}

/** Skeleton berbentuk dasbor — hanya untuk rute aplikasi di dalam shell. */
export function AppLoadingScreen() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Memuat aplikasi"
      data-testid="app-loading"
      className="p-4 sm:p-6 space-y-4 max-w-md mx-auto animate-fade-in-delayed"
    >
      <span className="sr-only">Memuat...</span>
      {/* Header Skeleton */}
      <div className="flex items-center justify-between pb-2">
        <div className="space-y-2">
          <div className="h-4 w-32 rounded-lg bg-gray-200 dark:bg-gray-700/80" />
          <div className="h-6 w-48 rounded-xl bg-gray-300 dark:bg-gray-600/80" />
        </div>
        <div className="w-10 h-10 rounded-full bg-gray-200 dark:bg-gray-700/80" />
      </div>

      {/* Main Card Skeleton */}
      <div className="rounded-[26px] bg-white/80 dark:bg-gray-800/80 p-5 space-y-4 border border-white/80 dark:border-gray-700/50 shadow-sm backdrop-blur-md">
        <div className="h-4 w-28 rounded-lg bg-gray-200 dark:bg-gray-700/80" />
        <div className="h-8 w-40 rounded-xl bg-gray-300 dark:bg-gray-600/80" />
        <div className="grid grid-cols-2 gap-3 pt-2">
          <div className="h-16 rounded-2xl bg-gray-100 dark:bg-gray-700/50" />
          <div className="h-16 rounded-2xl bg-gray-100 dark:bg-gray-700/50" />
        </div>
      </div>

      {/* Quick Action Grid Skeleton */}
      <div className="grid grid-cols-4 gap-2">
        {[1, 2, 3, 4].map(i => (
          <div
            key={i}
            className="h-20 rounded-2xl bg-white/80 dark:bg-gray-800/80 border border-white/80 dark:border-gray-700/50"
          />
        ))}
      </div>

      {/* Detail Container Skeleton */}
      <div className="rounded-[26px] bg-white/80 dark:bg-gray-800/80 p-5 h-56 border border-white/80 dark:border-gray-700/50 animate-pulse" />
    </div>
  )
}

function NotFoundPage() {
  const { pathname } = useLocation()
  const inApp = pathname === '/app' || pathname.startsWith('/app/')
  return (
    <main className="max-w-md mx-auto px-4 py-20 text-center space-y-4">
      <p className="text-5xl font-black text-indigo-600">404</p>
      <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">Halaman tidak ditemukan</h1>
      <p className="text-sm text-slate-600 dark:text-slate-400">
        Alamat yang Anda buka tidak ada atau sudah dipindahkan. Periksa kembali tautannya.
      </p>
      <Link
        to={inApp ? '/app' : '/'}
        className="inline-flex min-h-11 items-center justify-center px-5 py-2.5 rounded-2xl bg-indigo-600 text-white text-sm font-bold"
      >
        {inApp ? 'Kembali ke Dasbor' : 'Kembali ke Beranda'}
      </Link>
    </main>
  )
}


function safeReturnPath(state: unknown): string {
  const from = (state as { from?: { pathname?: string; search?: string } } | null)?.from
  const path = from?.pathname
  // Only internal app paths; never an open redirect (#40).
  if (path && (path === '/app' || path.startsWith('/app/'))) {
    return path + (from?.search ?? '')
  }
  return '/app'
}

export function AppRoutes() {
  const { isAuthenticated, loading } = useAuth()
  const { theme, setTheme } = useTheme()
  const location = useLocation()

  useEffect(() => {
    document.title = routeTitle(location.pathname, location.search, location.hash)
  }, [location.pathname, location.search, location.hash])

  // Landing publik tidak perlu menunggu sesi: tampilkan segera, tombolnya
  // menyesuaikan setelah status auth diketahui.
  if (loading && location.pathname.startsWith('/app')) {
    return <AppLoadingScreen />
  }

  return (
    <Routes>
      {/* Root Landing / Welcome Page */}
      <Route
        path="/"
        element={
          <ErrorBoundary fallbackTitle="Kendala Memuat Halaman Utama">
            <Suspense fallback={<PublicLoadingScreen />}>
              <LandingPage />
            </Suspense>
          </ErrorBoundary>
        }
      />

      {/* Public Routes */}
      <Route
        path="/changelog"
        element={
          <ErrorBoundary fallbackTitle="Kendala Memuat Changelog">
            <Suspense fallback={<PublicLoadingScreen />}>
              <ChangelogPage />
            </Suspense>
          </ErrorBoundary>
        }
      />
      <Route
        path="/login"
        element={
          isAuthenticated && !location.search.includes('reset=true') && !location.hash.includes('type=recovery') ? (
            <Navigate to={safeReturnPath(location.state)} replace />
          ) : (
            <LoginPage />
          )
        }
      />

      <Route
        path="/lupa-kata-sandi"
        element={
          isAuthenticated ? (
            <Navigate to="/app" replace />
          ) : (
            <LoginPage initialMode="forgot_password" />
          )
        }
      />

      {/* Protected Routes with App Shell */}
      <Route
        path="/app"
        element={
          <ProtectedRoute>
            <AppLayout theme={theme} onThemeChange={setTheme} title="Worksphere" />
          </ProtectedRoute>
        }
      >
        <Route
          index
          element={
            <ErrorBoundary fallbackTitle="Kendala Memuat Dashboard">
              <Suspense fallback={<AppLoadingScreen />}>
                <PermissionGuard>
                  <DashboardPage />
                </PermissionGuard>
              </Suspense>
            </ErrorBoundary>
          }
        />
        <Route
          path="attendance"
          element={
            <ErrorBoundary fallbackTitle="Kendala Memuat Halaman Presensi">
              <Suspense fallback={<AppLoadingScreen />}>
                <PermissionGuard module="attendance">
                  <AttendancePage />
                </PermissionGuard>
              </Suspense>
            </ErrorBoundary>
          }
        />
        <Route
          path="finance"
          element={
            <ErrorBoundary fallbackTitle="Kendala Memuat Halaman Keuangan">
              <Suspense fallback={<AppLoadingScreen />}>
                <PermissionGuard module="finance">
                  <FinancePage />
                </PermissionGuard>
              </Suspense>
            </ErrorBoundary>
          }
        />
        <Route
          path="todo"
          element={
            <ErrorBoundary fallbackTitle="Kendala Memuat Halaman To-Do">
              <Suspense fallback={<AppLoadingScreen />}>
                <PermissionGuard module="todo">
                  <TodoPage />
                </PermissionGuard>
              </Suspense>
            </ErrorBoundary>
          }
        />
        <Route
          path="admin"
          element={
            <ErrorBoundary fallbackTitle="Kendala Memuat Panel Admin">
              <Suspense fallback={<AppLoadingScreen />}>
                <AdminGuard>
                  <AdminPage />
                </AdminGuard>
              </Suspense>
            </ErrorBoundary>
          }
        />
      </Route>

      <Route path="/app/*" element={<NotFoundPage />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}

function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <AuthProvider>
          <AppRoutes />
          <Toaster />
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  )
}

export default App
