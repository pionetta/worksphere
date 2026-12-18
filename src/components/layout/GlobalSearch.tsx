import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  searchGlobal,
  SEARCH_MIN_LENGTH,
  type SearchGroup,
  type SearchResultItem,
} from '@/lib/globalSearch'

export interface GlobalSearchProps {
  userId?: string | null
  /** Test seam: fixed results instead of reading Dexie. */
  initialGroups?: SearchGroup[]
  onNavigate?: (href: string) => void
}

const DEBOUNCE_MS = 200

export function GlobalSearch({ userId, initialGroups, onNavigate }: GlobalSearchProps) {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [groups, setGroups] = useState<SearchGroup[]>(initialGroups ?? [])
  const [searched, setSearched] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  // Ctrl/Cmd+K membuka pencarian dari mana pun di aplikasi.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen(true)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    if (open) inputRef.current?.focus()
  }, [open])

  useEffect(() => {
    if (!open) return
    const onClick = (e: MouseEvent | TouchEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    document.addEventListener('touchstart', onClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onClick)
      document.removeEventListener('touchstart', onClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  // Debounce: cari setelah ketikan berhenti sejenak.
  useEffect(() => {
    if (!open || initialGroups) return
    if (!userId || query.trim().length < SEARCH_MIN_LENGTH) {
      setGroups([])
      setSearched(false)
      return
    }
    let cancelled = false
    const timer = setTimeout(() => {
      void searchGlobal(userId, query)
        .then(result => {
          if (cancelled) return
          setGroups(result)
          setSearched(true)
        })
        .catch(() => {
          if (cancelled) return
          setGroups([])
          setSearched(true)
        })
    }, DEBOUNCE_MS)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [open, query, userId, initialGroups])

  const handleItem = (item: SearchResultItem) => {
    setOpen(false)
    setQuery('')
    if (onNavigate) onNavigate(item.href)
    else navigate(item.href)
  }

  const showEmpty =
    open &&
    query.trim().length >= SEARCH_MIN_LENGTH &&
    (searched || initialGroups != null) &&
    groups.length === 0

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen(prev => !prev)}
        className="w-9 h-9 rounded-full bg-[#F0F3F8] dark:bg-[#1E232D] border border-white/70 dark:border-white/10 shadow-[-3px_-3px_6px_rgba(255,255,255,0.9),3px_3px_6px_rgba(163,177,198,0.35)] dark:shadow-[-2px_-2px_5px_rgba(255,255,255,0.03),2px_2px_5px_rgba(0,0,0,0.4)] flex items-center justify-center text-slate-700 dark:text-slate-200 hover:scale-105 active:scale-95 transition-all cursor-pointer"
        aria-label="Pencarian"
        aria-expanded={open}
        title="Cari (Ctrl+K)"
      >
        <Search className="w-4 h-4" />
      </button>

      {open && (
        <div className="absolute top-12 right-0 z-50 w-80 max-w-[88vw] rounded-2xl bg-[#F0F3F8] dark:bg-[#1E232D] border border-white/70 dark:border-white/10 shadow-[-8px_-8px_16px_rgba(255,255,255,0.9),8px_8px_16px_rgba(163,177,198,0.35)] dark:shadow-[-6px_-6px_14px_rgba(255,255,255,0.03),6px_6px_14px_rgba(0,0,0,0.5)] p-2 animate-in fade-in zoom-in-95 duration-150">
          <div className="flex items-center gap-2 px-2 py-1.5">
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              ref={inputRef}
              type="search"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Cari transaksi, tugas, catatan…"
              aria-label="Kata kunci pencarian"
              className="flex-1 min-w-0 bg-transparent text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 outline-hidden"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Hapus kata kunci"
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="max-h-[60vh] overflow-y-auto">
            {query.trim().length < SEARCH_MIN_LENGTH && (
              <p className="px-2 py-3 text-xs text-slate-500 dark:text-slate-400">
                Ketik minimal {SEARCH_MIN_LENGTH} huruf untuk mencari di seluruh aplikasi.
              </p>
            )}

            {showEmpty && (
              <p className="px-2 py-3 text-xs text-slate-500 dark:text-slate-400" role="status">
                Tidak ada hasil untuk “{query.trim()}”.
              </p>
            )}

            {groups.map(group => (
              <div key={group.kind} className="py-1">
                <p className="px-2 pt-1.5 pb-1 text-[10px] font-bold uppercase tracking-wide text-slate-400 dark:text-slate-500">
                  {group.label}
                </p>
                {group.items.map(item => (
                  <button
                    key={`${item.kind}-${item.id}`}
                    type="button"
                    onClick={() => handleItem(item)}
                    className={cn(
                      'w-full text-left px-2 py-2 rounded-xl hover:bg-white/60 dark:hover:bg-slate-800/60 transition-colors cursor-pointer',
                    )}
                  >
                    <span className="block text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                      {item.title}
                    </span>
                    <span className="block text-[10px] text-slate-500 dark:text-slate-400 truncate">
                      {item.subtitle}
                    </span>
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
