# Fase 3 — Catatan PWA, DNS (#38), dan Env Preview (#43)

## Service worker (#24)
Satu-satunya service worker adalah hasil `vite-plugin-pwa` (generateSW)
di `/sw.js`, didaftarkan oleh `registerSW.js` dengan `autoUpdate`
(skipWaiting + clientsClaim): versi baru langsung aktif pada kunjungan
berikutnya tanpa prompt. `public/sw.js` dan `public/manifest.json` manual
dihapus karena bertabrakan nama dengan hasil plugin; registrasi manual di
`src/main.tsx` juga dihapus.

Respons API Supabase terautentikasi tidak pernah di-cache: tidak ada
runtimeCaching untuk `supabase.co`. Runtime cache hanya font Google dan
gambar. Data offline hidup di Dexie/IndexedDB, dan wipe cache saat logout
(Fase 1, `src/lib/clearLocalData.ts`) tetap menghapus semua Cache Storage.

Catatan pengguna lama: cache lama `worksphere-static-v3`,
`worksphere-api-v1`, dan `supabase-cache` dibersihkan oleh
`cleanupOutdatedCaches` saat SW baru aktif; logout juga menghapusnya.

## DNS worksphere.my.id (#38) — perlu tindakan manual di registrar
Kode tidak bisa mengubah DNS. Nameserver domain saat ini campuran
IDwebhost dan Vercel DNS sehingga resolusi tidak konsisten. Pilih SATU:

Opsi A (disarankan, paling sederhana): pakai nameserver Vercel saja.
1. Di IDwebhost, ganti nameserver domain ke dua nameserver Vercel yang
   ditampilkan di Vercel Dashboard > Domains > worksphere.my.id.
2. Di Vercel, pastikan domain worksphere.my.id dan www.worksphere.my.id
   terhubung ke project worksphere; Vercel membuat record A/CNAME sendiri.
3. Tunggu propagasi (hingga 24-48 jam), lalu verifikasi di Vercel bahwa
   domain berstatus Valid dan sertifikat HTTPS terbit.

Opsi B: tetap nameserver IDwebhost, buat record manual sesuai petunjuk
Vercel Dashboard > Domains (biasanya A @ ke IP Vercel dan CNAME www ke
cname.vercel-dns.com). Nilai persisnya ambil dari dashboard saat itu juga,
jangan dari dokumen ini, karena Vercel bisa mengubahnya.

Jangan mencampur nameserver dua penyedia.

## Env Preview Vercel (#43) — perlu tindakan manual di Vercel
Deployment Preview saat ini tidak punya env Supabase sehingga aplikasi
gagal di preview. Di Vercel Dashboard > project worksphere > Settings >
Environment Variables, tambahkan untuk environment Preview (dan
Development bila perlu) nilai yang sama dengan Production:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

Keduanya nilai publik anon yang memang tertanam di bundle browser;
keamanan bergantung pada RLS (sudah diperketat di Fase 0), bukan pada
kerahasiaan kunci ini. Jangan pernah menaruh service_role key di variabel
VITE_*.
