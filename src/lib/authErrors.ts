/** Petakan error backend (Supabase, berbahasa Inggris) ke pesan ramah Bahasa Indonesia. */
export function mapAuthError(message: string | undefined, fallback: string): string {
  const msg = (message || '').toLowerCase()
  if (msg.includes('invalid login') || msg.includes('invalid credentials'))
    return 'Email atau kata sandi salah.'
  if (msg.includes('email not confirmed') || msg.includes('not confirmed'))
    return 'Email belum terkonfirmasi. Periksa kotak masuk Anda untuk tautan verifikasi.'
  if (
    msg.includes('too many') ||
    msg.includes('rate limit') ||
    msg.includes('over_email_send_rate_limit')
  )
    return 'Terlalu banyak percobaan. Tunggu beberapa menit sebelum mencoba lagi.'
  if (msg.includes('missing email or phone') || msg.includes('missing email'))
    return 'Email wajib diisi.'
  if (msg.includes('missing password') || msg.includes('password is required'))
    return 'Kata sandi wajib diisi.'
  if (msg.includes('invalid email') || msg.includes('unable to validate email'))
    return 'Format email tidak valid.'
  if (msg.includes('already registered') || msg.includes('already been registered'))
    return 'Email sudah terdaftar. Silakan langsung masuk.'
  if (msg.includes('password should be at least') || msg.includes('weak password'))
    return 'Kata sandi minimal 6 karakter dan wajib mengandung kombinasi huruf dan angka.'
  if (msg.includes('network') || msg.includes('fetch') || msg.includes('failed to fetch'))
    return 'Tidak dapat terhubung ke server. Periksa koneksi internet Anda.'
  if (msg.includes('provider is not enabled') || msg.includes('unsupported provider'))
    return 'Metode masuk ini belum diaktifkan. Gunakan email dan kata sandi.'
  if (msg.includes('signup is disabled') || msg.includes('signups not allowed'))
    return 'Pendaftaran akun baru sedang dinonaktifkan.'
  if (msg.includes('user not found')) return 'Akun dengan email tersebut tidak ditemukan.'
  return fallback
}
