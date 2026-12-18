/**
 * Data changelog publik Worksphere.
 *
 * Untuk menambah rilis baru: tambahkan entri baru di PALING ATAS array
 * `changelog` (terbaru dulu). Tanggal format ISO `YYYY-MM-DD`.
 * Hanya tulis fitur yang sudah hidup di produksi.
 */
export interface ChangelogEntry {
  /** Tanggal rilis, format ISO YYYY-MM-DD. */
  date: string
  /** Judul singkat rilis. */
  title: string
  /** Daftar perubahan, bahasa pengguna. */
  changes: string[]
}

export const changelog: ChangelogEntry[] = [
  {
    date: '2026-12-18',
    title: 'Mode fokus, pengingat, dan template transaksi',
    changes: [
      'Mode fokus tugas layar penuh dengan timer Pomodoro 25/5 dan preset durasi.',
      'Pengingat presensi dan tugas pada jam pilihan Anda.',
      'Template transaksi cepat: catat pengeluaran berulang sekali ketuk.',
      'Grafik arus kas 30 hari terakhir di Ringkasan keuangan.',
    ],
  },
  {
    date: '2026-12-18',
    title: 'Pencarian global dan tampilan lebih ringan',
    changes: [
      'Pencarian global dari header atau Ctrl/Cmd+K: transaksi, tugas, jurnal, wishlist, anggota, dompet, dan kategori.',
      'Halaman menampilkan data terakhir seketika, tanpa kedipan skeleton.',
      'Angka tabular di seluruh aplikasi dan kontras tema gelap yang lebih jelas.',
      'Halaman kosong kini mengajak membuat data pertama dengan tombol langsung.',
    ],
  },
  {
    date: '2026-12-18',
    title: 'Dashboard ringkasan dan tab keuangan baru',
    changes: [
      'Kartu "Hari Ini" di dashboard: saldo, tugas, absensi, dan kebiasaan dalam satu pandangan.',
      'Tab keuangan disederhanakan dari delapan menjadi lima; Rutin, Anggaran, Tabungan, dan Utang kini di tab Rencana.',
      'Unduh seluruh data Anda dalam satu berkas cadangan JSON dari profil.',
    ],
  },
  {
    date: '2026-12-18',
    title: 'Notifikasi undangan dan status sinkronisasi',
    changes: [
      'Lonceng notifikasi untuk undangan workspace/dompet dan tugas jatuh tempo.',
      'Indikator sinkronisasi berlabel teks: Tersinkron, Menyinkronkan, Menunggu jaringan, atau Gagal.',
      'Nama workspace/dompet kini tampil pada undangan yang belum dijawab.',
    ],
  },
  {
    date: '2026-12-17',
    title: 'Keamanan, sinkronisasi, dan kualitas menyeluruh',
    changes: [
      'Perketat keamanan data: setiap pengguna hanya bisa mengakses datanya sendiri dan yang dibagikan kepadanya.',
      'Sinkronisasi lebih andal: antrean berurutan, percobaan ulang otomatis, dan penghapusan yang menyebar ke semua perangkat.',
      'Kolaborasi workspace dan dompet bersama: undang anggota, terima undangan, dan berbagi tugas serta transaksi.',
      'Aplikasi lebih ringan diunduh dan dipasang sebagai PWA.',
    ],
  },
]
