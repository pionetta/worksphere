import { Link } from 'react-router-dom'
import { ArrowLeft, Sparkles } from 'lucide-react'
import { changelog } from '@/lib/changelog'

function formatDate(iso: string): string {
  const [year, month, day] = iso.split('-').map(Number)
  return new Date(year, month - 1, day).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

/** Halaman changelog publik — tanpa login (C15). */
export function ChangelogPage() {
  return (
    <div className="min-h-dvh bg-[#F7F7F5] dark:bg-[#090909] text-gray-900 dark:text-gray-100">
      <main className="max-w-2xl mx-auto px-4 py-10 sm:py-14">
        <Link
          to="/"
          className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden />
          Kembali ke Beranda
        </Link>

        <header className="mt-4 space-y-2">
          <h1 className="flex items-center gap-2 text-3xl font-black">
            <Sparkles className="w-7 h-7 text-indigo-600" aria-hidden />
            Apa yang Baru
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Catatan perubahan Worksphere, terbaru di atas.
          </p>
        </header>

        <ol className="mt-8 space-y-6">
          {changelog.map(entry => (
            <li
              key={`${entry.date}-${entry.title}`}
              className="rounded-[26px] bg-white/80 dark:bg-gray-800/80 border border-white/80 dark:border-gray-700/50 shadow-sm p-5 sm:p-6"
            >
              <time
                dateTime={entry.date}
                className="text-xs font-bold uppercase tracking-wide text-indigo-600 dark:text-indigo-400"
              >
                {formatDate(entry.date)}
              </time>
              <h2 className="mt-1 text-lg font-bold">{entry.title}</h2>
              <ul className="mt-3 space-y-2 text-sm text-slate-700 dark:text-slate-300 list-disc pl-5">
                {entry.changes.map(change => (
                  <li key={change}>{change}</li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      </main>
    </div>
  )
}
