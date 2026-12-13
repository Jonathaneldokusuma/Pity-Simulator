import { useState } from 'react'
import { ChevronUp, Search, X } from 'lucide-react'
import type { CatalogEntry } from './catalog'
import { findEntry, searchEntries } from './catalog'

/** A unit, weapon or set picture; shows initials when the database has no picture. */
export function EntryIcon({ list, name, className = '' }: { list: CatalogEntry[]; name: string; className?: string }) {
  const entry = findEntry(list, name)
  const [broken, setBroken] = useState(false)
  if (!entry || !entry.i || broken) {
    const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0]?.toUpperCase()).join('')
    return <span className={`entry-icon placeholder ${className}`} aria-hidden="true">{initials || '?'}</span>
  }
  return (
    <img className={`entry-icon r${entry.r ?? 0} ${className}`} src={entry.i} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} />
  )
}

/**
 * Search-and-click picker. With `max` > 1 it keeps an ordered list (best first);
 * names that are not in the database can still be added as typed.
 */
export function Picker({ label, list, value, onChange, max = 1, placeholder }: {
  label: string; list: CatalogEntry[]; value: string[]; onChange: (value: string[]) => void; max?: number; placeholder?: string
}) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(value.length === 0)
  const [star, setStar] = useState(0)
  const stars = [...new Set(list.map((entry) => entry.r).filter((r): r is number => !!r))].sort((a, b) => b - a)
  const results = searchEntries(star ? list.filter((entry) => entry.r === star) : list, query, 400)
  const full = value.length >= max
  const exact = query.trim() && list.some((entry) => entry.n.toLowerCase() === query.trim().toLowerCase())

  const add = (name: string) => {
    const clean = name.trim()
    if (!clean) return
    if (max === 1) {
      onChange([clean])
      setOpen(false)
    } else if (!value.some((item) => item.toLowerCase() === clean.toLowerCase()) && !full) {
      onChange([...value, clean])
    }
    setQuery('')
  }

  return (
    <div className="picker-field">
      <span className="picker-label">{label}{max > 1 ? ` (best first, up to ${max})` : ''}</span>
      {value.length > 0 && (
        <ol className={`picked ${max === 1 ? 'single' : ''}`}>
          {value.map((name, index) => (
            <li key={name}>
              <EntryIcon list={list} name={name} />
              <span>{name}</span>
              {max > 1 && index > 0 && (
                <button type="button" className="mini" aria-label={`Move ${name} up`} onClick={() => {
                  const next = [...value]
                  ;[next[index - 1], next[index]] = [next[index], next[index - 1]]
                  onChange(next)
                }}><ChevronUp size={14} /></button>
              )}
              <button type="button" className="mini" aria-label={`Remove ${name}`} onClick={() => { onChange(value.filter((item) => item !== name)); if (max === 1) setOpen(true) }}><X size={14} /></button>
            </li>
          ))}
          {max === 1 && !open && <li className="change"><button type="button" className="link small" onClick={() => setOpen(true)}>Change</button></li>}
        </ol>
      )}
      {(open || max > 1) && !(max > 1 && full) && (
        <div className="picker-box">
          <label className="picker-search">
            <Search size={15} aria-hidden="true" />
            <input
              value={query}
              placeholder={placeholder ?? `Search ${label.toLowerCase()}`}
              aria-label={`Search ${label}`}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  add(results[0] && query ? results[0].n : query)
                }
              }}
            />
          </label>
          {stars.length > 1 && (
            <div className="picker-stars" role="group" aria-label="Filter by rarity">
              <button type="button" className={star === 0 ? 'active' : ''} onClick={() => setStar(0)}>All</button>
              {stars.map((r) => (
                <button key={r} type="button" className={star === r ? 'active' : ''} onClick={() => setStar(r)}>{r}★</button>
              ))}
            </div>
          )}
          {list.length > 0 && (
            <div className="picker-grid" role="listbox" aria-label={label}>
              {results.map((entry) => (
                <button key={entry.n} type="button" role="option" aria-selected={value.includes(entry.n)} className={value.includes(entry.n) ? 'on' : ''} onClick={() => add(entry.n)} title={entry.n}>
                  <EntryIcon list={list} name={entry.n} />
                  <span>{entry.n}</span>
                </button>
              ))}
              {results.length === 0 && <p className="picker-none">No match in the database.</p>}
            </div>
          )}
          {query.trim() && !exact && (
            <button type="button" className="link small" onClick={() => add(query)}>Use “{query.trim()}” as typed</button>
          )}
        </div>
      )}
    </div>
  )
}
