# Status issue lama #4–#16 — ditinjau 17 Desember 2026 (Fase 4), diperbarui 18 Desember 2026

Tinjauan kode setelah Fase 0–3. Issue tidak ditutup dari sini; penutupan
memerlukan verifikasi visual/keputusan pemilik.

Pembaruan 18 Desember 2026 (cabang fix/sisa-issue): #4, #5, #6, #8, #10,
#11, #12, #13, #14, #15 diperbaiki di kode; #7 dan #9 selesai Fase 2.
Verifikasi visual tema gelap tetap disarankan sekali di perangkat.
#16 masih menunggu daftar asli audit 24 Nov.

| Issue | Judul singkat | Status | Bukti |
|---|---|---|---|
| #4 | Setor tabungan tidak mengurangi saldo dompet | Masih terbuka | `addToSavings` hanya menambah `current_amount`, tanpa pilihan sumber dana |
| #5 | Mode demo kosong tanpa data contoh | Masih terbuka | Demo hanya membuat identitas demo, tidak ada seeding data contoh |
| #6 | Bayangan kartu halo putih di tema gelap | Perlu verifikasi visual | Token shadow kini hitam transparan (`src/index.css`), belum dicek visual |
| #7 | Markdown mentah di kartu fitur landing | Selesai Fase 2 | Dirender miring, PR #49 |
| #8 | Footer landing redup di tema gelap | Perlu verifikasi visual | Belum diubah khusus |
| #9 | Lencana "100% Hadir" menyesatkan | Selesai Fase 2 | Badge "Belum ada data", PR #49 |
| #10 | Label kategori terpotong di dialog transaksi | Perlu verifikasi visual | Belum diubah khusus |
| #11 | Pil info setor tabungan kontras rendah | Perlu verifikasi visual | Belum diubah khusus |
| #12 | Bar Analisis Beban Tugas mudah disalahartikan | Masih terbuka | Belum diubah |
| #13 | Deskripsi widget terpotong | Perlu verifikasi visual | Belum diubah khusus |
| #14 | Halaman masuk tanpa tautan kembali | Masih terbuka | Hanya ada "Kembali ke Halaman Masuk" antar-mode, bukan ke landing |
| #15 | Singkatan M/B/T wishlist tidak dijelaskan | Masih terbuka | Belum ada penjelasan di UI |
| #16 | Lima hal belum terverifikasi audit 24 Nov | Masih terbuka | Perlu daftar aslinya untuk verifikasi satu per satu |

## worksphere-mobile (Vercel)

Rekomendasi: arsipkan/hapus proyek `worksphere-mobile` di Vercel bila memang
sudah digantikan aplikasi utama — proyek itu tanpa repo Git, tanpa env, tanpa
domain kustom, dan deployment terakhir 18 Agustus 2026 (audit 16 Des 2026).
Penghapusan adalah tindakan manual pemilik di dashboard Vercel; tidak
dilakukan dari kode.
