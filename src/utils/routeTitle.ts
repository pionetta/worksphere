const ROUTE_TITLES: Record<string, string> = {
  '/': 'Worksphere — Absensi, Keuangan & To-Do',
  '/changelog': 'Apa yang Baru — Worksphere',
  '/login': 'Masuk — Worksphere',
  '/lupa-kata-sandi': 'Lupa Kata Sandi — Worksphere',
  '/app': 'Dasbor — Worksphere',
  '/app/attendance': 'Presensi — Worksphere',
  '/app/finance': 'Keuangan — Worksphere',
  '/app/todo': 'Tugas — Worksphere',
  '/app/admin': 'Panel Admin — Worksphere',
}

export function routeTitle(pathname: string, search = '', hash = ''): string {
  if (pathname === '/login' && (search.includes('reset=true') || hash.includes('type=recovery'))) {
    return 'Atur Ulang Kata Sandi — Worksphere'
  }
  return ROUTE_TITLES[pathname] ?? 'Halaman Tidak Ditemukan — Worksphere'
}
