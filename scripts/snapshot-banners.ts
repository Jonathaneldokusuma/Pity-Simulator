// Regenerates src/data/snapshots/<game>.json (offline fallback for /api/banners).
// Run: npm run banners:snapshot. A game's file is only rewritten when its banners changed,
// and a blocked/empty fetch never replaces good data.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { SLUGS, parseBanners } from '../api/_parse.ts'

const keep = ['id', 'name', 'version', 'phase', 'startAt', 'imageUrl', 'collab'] as const

for (const [game, slug] of Object.entries(SLUGS)) {
  const file = new URL(`../src/data/snapshots/${game}.json`, import.meta.url)
  const previous = existsSync(file) ? readFileSync(file, 'utf8') : ''
  const response = await fetch(`https://bannerhistory.app/en/${slug}`, {
    headers: { 'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36' },
  })
  const banners = response.ok ? parseBanners(await response.text(), game) : []
  const slim = banners.map((banner) => Object.fromEntries(keep.map((key) => [key, banner[key]])))
  const next = JSON.stringify(slim)
  if (slim.length > 0 && next !== previous) writeFileSync(file, next)
  console.log(game.padEnd(10), response.status, slim.length, slim.length > 0 && next !== previous ? 'updated' : 'unchanged')
}

// Small cover map (latest released banner icon per game) for the game tabs.
const covers: Record<string, string> = {}
for (const game of Object.keys(SLUGS)) {
  const file = new URL(`../src/data/snapshots/${game}.json`, import.meta.url)
  if (!existsSync(file)) continue
  const banners = JSON.parse(readFileSync(file, 'utf8')) as { imageUrl: string; startAt: string }[]
  const now = new Date().toISOString().slice(0, 10)
  covers[game] = (banners.find((banner) => banner.imageUrl && banner.startAt.slice(0, 10) <= now) ?? banners[0])?.imageUrl ?? ''
}
writeFileSync(new URL('../src/data/gameCovers.json', import.meta.url), JSON.stringify(covers, null, 1))
