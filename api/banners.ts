import { SLUGS, parseBanners } from './_parse.js'

// GET /api/banners?game=zzz|genshin|hsr|wuwa
// Proxies bannerhistory.app (no CORS) and returns parsed 5-star banner records.
// Cached at the edge for 6h, served stale for a day while revalidating.
export async function GET(request: Request) {
  const game = new URL(request.url).searchParams.get('game') ?? ''
  const slug = SLUGS[game]
  if (!slug) return Response.json({ error: 'unknown game', games: Object.keys(SLUGS) }, { status: 400 })
  try {
    const upstream = await fetch(`https://bannerhistory.app/en/${slug}`, { headers: { 'user-agent': 'pity-simulator' } })
    if (!upstream.ok) throw new Error(`upstream ${upstream.status}`)
    const banners = parseBanners(await upstream.text(), game)
    if (banners.length === 0) throw new Error('no banners parsed')
    return Response.json({ game, source: `https://bannerhistory.app/en/${slug}`, updatedAt: new Date().toISOString(), banners }, {
      headers: { 'cache-control': 'public, s-maxage=21600, stale-while-revalidate=86400', 'access-control-allow-origin': '*' },
    })
  } catch (error) {
    return Response.json({ error: String(error) }, { status: 502 })
  }
}
