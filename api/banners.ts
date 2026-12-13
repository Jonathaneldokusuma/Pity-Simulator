import { SLUGS, fetchGameBanners } from './_parse.js'

// Runs on Vercel's Edge network (different egress than serverless functions).
export const config = { runtime: 'edge' }

// GET /api/banners?game=genshin|hsr|zzz|wuwa|arknights|...
// Proxies bannerhistory.app (no CORS) and returns parsed banner records,
// cached at the edge for 3h. The client falls back to its bundled snapshot
// (refreshed by CI every 6h) whenever this fails.
export default async function handler(request: Request) {
  const game = new URL(request.url).searchParams.get('game') ?? ''
  if (!SLUGS[game]) return Response.json({ error: 'unknown game', games: Object.keys(SLUGS) }, { status: 400 })
  try {
    const banners = await fetchGameBanners(game)
    return Response.json({ game, updatedAt: new Date().toISOString(), banners }, {
      headers: { 'cache-control': 'public, s-maxage=10800, stale-while-revalidate=86400', 'access-control-allow-origin': '*' },
    })
  } catch (error) {
    return Response.json({ error: String(error) }, { status: 502, headers: { 'cache-control': 'public, s-maxage=600' } })
  }
}
