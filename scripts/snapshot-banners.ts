// Regenerates src/data/snapshots/<game>.json + src/data/gameCovers.json,
// the offline fallback for /api/banners. Run: npm run banners:snapshot
// A game's file is only rewritten when its banners changed; a blocked or
// empty fetch never replaces good data.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { SLUGS, fetchGameBanners } from '../api/_parse.ts'

const keep = ['id', 'name', 'version', 'phase', 'startAt', 'imageUrl', 'collab', 'category', 'featured', 'art', 'fourStars', 'portrait'] as const
const covers: Record<string, string> = {}

for (const game of Object.keys(SLUGS)) {
  const file = new URL(`../src/data/snapshots/${game}.json`, import.meta.url)
  const previous = existsSync(file) ? readFileSync(file, 'utf8') : ''
  let status = 'unchanged'
  try {
    const banners = await fetchGameBanners(game)
    const slim = banners.map((banner) => Object.fromEntries(keep.filter((key) => banner[key] !== undefined).map((key) => [key, banner[key]])))
    const next = JSON.stringify(slim)
    if (next !== previous) { writeFileSync(file, next); status = `updated (${slim.length})` }
  } catch (error) {
    status = `kept old data: ${String(error)}`
  }
  console.log(game.padEnd(10), status)
  if (existsSync(file)) {
    const saved = JSON.parse(readFileSync(file, 'utf8')) as { imageUrl: string; category?: string }[]
    covers[game] = saved.find((banner) => banner.imageUrl && (!banner.category || banner.category === 'character' || banner.category === 'limited'))?.imageUrl ?? ''
  }
}
writeFileSync(new URL('../src/data/gameCovers.json', import.meta.url), JSON.stringify(covers, null, 1))
