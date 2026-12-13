// Regenerates src/data/bannerSnapshot.json (offline fallback for /api/banners).
// Run: npm run banners:snapshot. Leaves the file untouched when nothing changed.
import { readFileSync, writeFileSync } from 'node:fs'
import { SLUGS, parseBanners } from '../api/_parse.ts'

const file = new URL('../src/data/bannerSnapshot.json', import.meta.url)
const previous = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>
const next: Record<string, unknown> = {}
for (const [game, slug] of Object.entries(SLUGS)) {
  const response = await fetch(`https://bannerhistory.app/en/${slug}`, {
    headers: { 'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36' },
  })
  const banners = response.ok ? parseBanners(await response.text(), game) : []
  console.log(game, response.status, banners.length)
  // Never replace good data with an empty/blocked result.
  next[game] = banners.length > 0 ? banners : previous[game]
}
const changed = Object.keys(SLUGS).some((game) => JSON.stringify(next[game]) !== JSON.stringify(previous[game]))
if (changed) {
  writeFileSync(file, JSON.stringify({ updatedAt: new Date().toISOString(), ...next }))
  console.log('snapshot updated')
} else console.log('no changes')
