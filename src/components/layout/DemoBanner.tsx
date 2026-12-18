import { FlaskConical } from 'lucide-react'
import type { User } from '@supabase/supabase-js'
import { isDemoUser } from '@/lib/authCore'

/**
 * Label mode demo (C16): tampil di seluruh halaman aplikasi selama akun
 * demo aktif, agar data contoh tidak dikira data asli.
 */
export function DemoBanner({ user }: { user: User | null }) {
  if (!isDemoUser(user)) return null
  return (
    <div
      role="status"
      className="flex items-center justify-center gap-2 bg-amber-100 px-4 py-1.5 text-center text-xs font-semibold text-amber-900 dark:bg-amber-500/20 dark:text-amber-200"
    >
      <FlaskConical className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>
        Mode Demo — data contoh. Perubahan hanya tersimpan di perangkat ini.
      </span>
    </div>
  )
}
