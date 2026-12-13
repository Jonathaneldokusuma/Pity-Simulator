import { useEffect, useState } from 'react'

/** n: name, i: picture, r: rarity, d: set bonuses as [pieces, effect]. */
export type CatalogEntry = { n: string; i: string; r?: number; d?: [string, string][] }
export type Catalog = { units: CatalogEntry[]; weapons: CatalogEntry[]; sets: CatalogEntry[]; extras?: CatalogEntry[] }

const EMPTY: Catalog = { units: [], weapons: [], sets: [] }
const modules = import.meta.glob<Catalog>('./data/catalog/*.json', { import: 'default' })
const cache = new Map<string, Catalog>()

export function useCatalog(game: string): Catalog {
  const [, setLoaded] = useState(0)
  useEffect(() => {
    if (cache.has(game)) return
    const load = modules[`./data/catalog/${game}.json`]
    if (!load) return
    let live = true
    void load().then((catalog) => {
      cache.set(game, catalog)
      if (live) setLoaded((count) => count + 1)
    })
    return () => { live = false }
  }, [game])
  return cache.get(game) ?? EMPTY
}

const norm = (text: string) => text.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').trim()

/**
 * Finds an entry by a name a player typed: exact first, then a whole-word match
 * ("Ayaka" -> "Kamisato Ayaka"), then a prefix ("Fu" -> "Fu Xuan").
 */
export function findEntry(list: CatalogEntry[], name: string): CatalogEntry | undefined {
  const wanted = norm(name)
  if (!wanted) return undefined
  const exact = list.find((entry) => norm(entry.n) === wanted)
  if (exact) return exact
  const word = list.find((entry) => ` ${norm(entry.n)} `.includes(` ${wanted} `))
  if (word) return word
  return wanted.length >= 3 ? list.find((entry) => norm(entry.n).startsWith(wanted)) : undefined
}

export function searchEntries(list: CatalogEntry[], query: string, limit = 60): CatalogEntry[] {
  const wanted = norm(query)
  if (!wanted) return list.slice(0, limit)
  return list.filter((entry) => norm(entry.n).includes(wanted)).slice(0, limit)
}
