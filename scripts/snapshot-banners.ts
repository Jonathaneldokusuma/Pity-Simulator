// Regenerates src/data/bannerSnapshot.json (offline fallback for /api/banners).
// Run: npm run banners:snapshot
import { writeFileSync } from 'node:fs'
import { SLUGS, parseBanners } from '../api/_parse.ts'

const out: Record<string, unknown> = { updatedAt: new Date().toISOString() }
for (const [game, slug] of Object.entries(SLUGS)) {
  const html = await (await fetch(`https://bannerhistory.app/en/${slug}`)).text()
  const banners = parseBanners(html, game)
  console.log(game, banners.length)
  out[game] = banners
}
writeFileSync(new URL('../src/data/bannerSnapshot.json', import.meta.url), JSON.stringify(out))
