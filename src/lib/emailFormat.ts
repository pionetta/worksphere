// Masuk/daftar/pemulihan hanya memakai email (keputusan 21 Des 2026:
// login nomor HP tidak ditambahkan). Pemeriksaan format minimal agar
// nomor HP yang terketik mendapat penjelasan, bukan error backend.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function isEmailFormat(value: string): boolean {
  return EMAIL_PATTERN.test(value.trim())
}
