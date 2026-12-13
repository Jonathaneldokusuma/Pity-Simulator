export const config = { runtime: 'edge' }

/** Only these image hosts can be fetched, so this is never an open proxy. */
const HOSTS: Record<string, string> = {
  'static.wikia.nocookie.net': 'https://www.fandom.com/',
  'endfield.wiki.gg': 'https://endfield.wiki.gg/',
  'iopwiki.com': 'https://iopwiki.com/',
}

/**
 * GET /api/img?u=<image url>
 * Serves wiki pictures that block hotlinking; Vercel's CDN caches each one for 30 days.
 */
export default async function handler(request: Request): Promise<Response> {
  const raw = new URL(request.url).searchParams.get('u') ?? ''
  let target: URL
  try {
    target = new URL(raw)
  } catch {
    return new Response('Bad image link', { status: 400 })
  }
  const referer = HOSTS[target.hostname]
  if (target.protocol !== 'https:' || !referer) return new Response('Host not allowed', { status: 403 })

  const upstream = await fetch(target, {
    headers: { 'user-agent': 'Mozilla/5.0 (compatible; GachaHub/1.0; fan site image cache)', referer, accept: 'image/*' },
  }).catch(() => null)
  const type = upstream?.headers.get('content-type') ?? ''
  if (!upstream || !upstream.ok || !type.startsWith('image/') || type.includes('svg')) {
    return new Response('Image unavailable', { status: 502, headers: { 'cache-control': 'public, s-maxage=600' } })
  }
  const size = Number(upstream.headers.get('content-length') ?? 0)
  if (size > 3_000_000) return new Response('Image too large', { status: 413 })
  return new Response(upstream.body, {
    headers: {
      'content-type': type,
      'cache-control': 'public, max-age=86400, s-maxage=2592000, stale-while-revalidate=604800',
      'x-content-type-options': 'nosniff',
    },
  })
}
