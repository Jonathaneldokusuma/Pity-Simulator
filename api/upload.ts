import { put } from '@vercel/blob'
import { requireUser } from './_auth.js'
import { handler, HttpError, json, readBody, sql } from './_db.js'

// Node.js runtime: the Blob upload library needs Node modules that Edge lacks.
export const config = { runtime: 'nodejs' }

const MAX_BYTES = 2_500_000

/** Checks the file's first bytes, so only real images are stored. */
function imageType(bytes: Uint8Array): 'webp' | 'png' | 'jpg' | null {
  const ascii = (start: number, end: number) => String.fromCharCode(...bytes.slice(start, end))
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'webp'
  if (bytes[0] === 0x89 && ascii(1, 4) === 'PNG') return 'png'
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg'
  return null
}

/**
 * POST /api/upload { data: base64 image } -> { url }
 * The browser shrinks and re-encodes pictures (which also strips location data) before sending.
 */
export const POST = handler(async (request) => {
  if (request.method !== 'POST') throw new HttpError(405, 'Method not allowed.')
  const user = await requireUser(request)
  const db = sql()
  if (user.role === 'member') {
    const rows = await db`SELECT count(*)::int AS n FROM uploads WHERE user_id = ${user.id} AND created_at > now() - interval '1 hour'`
    if ((rows[0]?.n ?? 0) >= 20) throw new HttpError(429, 'Upload limit reached (20 an hour). Try again later.')
  }
  const body = await readBody(request, 3_600_000)
  if (typeof body.data !== 'string') throw new HttpError(400, 'No image sent.')
  let bytes: Uint8Array
  try {
    bytes = Uint8Array.from(atob(body.data), (char) => char.charCodeAt(0))
  } catch {
    throw new HttpError(400, 'Invalid image data.')
  }
  if (bytes.length > MAX_BYTES) throw new HttpError(413, 'Image is too large.')
  const type = imageType(bytes)
  if (!type) throw new HttpError(415, 'Only JPG, PNG or WebP images.')
  const contentType = type === 'jpg' ? 'image/jpeg' : `image/${type}`
  const blob = await put(`forum/${user.id}/${crypto.randomUUID()}.${type}`, new Blob([bytes as Uint8Array<ArrayBuffer>], { type: contentType }), {
    access: 'public',
    contentType,
    addRandomSuffix: false,
    cacheControlMaxAge: 31_536_000,
  })
  await db`INSERT INTO uploads (user_id, url, bytes) VALUES (${user.id}, ${blob.url}, ${bytes.length})`
  return json({ url: blob.url }, 201)
})
