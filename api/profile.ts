import { currentUser, requireUser } from './_auth.js'
import { GAMES } from './_banner.js'
import { text } from './_content.js'
import { handler, HttpError, json, readBody, sql } from './_db.js'

export const config = { runtime: 'edge' }

const ACCENTS = ['', '#3b82f6', '#8b5cf6', '#ec4899', '#ef4444', '#f97316', '#f2c94c', '#22c55e', '#06b6d4', '#94a3b8']

/** A picture link: this site's own paths, or an https address. Never javascript:, data: or protocol-relative. */
function picture(value: unknown, field: string): string {
  const url = text(value, field, 600)
  if (!url) return ''
  if (/^\/(?!\/)[\w\-./?=&%]*$/.test(url)) return url
  try {
    const parsed = new URL(url)
    if (parsed.protocol === 'https:' && !parsed.username && !parsed.password) return parsed.toString()
  } catch { /* fall through */ }
  throw new HttpError(400, `${field}: use a picture from the list or an https link.`)
}

type Profile = {
  games: string[]
  mains: { game: string; name: string; image: string }[]
  uids: Record<string, string>
  status: string
}

function cleanProfile(raw: unknown): Profile {
  const body = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const games = Array.isArray(body.games) ? body.games.filter((game): game is string => typeof game === 'string' && GAMES.includes(game)) : []
  if (games.length > 13) throw new HttpError(400, 'Too many games.')
  const mainsRaw = Array.isArray(body.mains) ? body.mains : []
  if (mainsRaw.length > 8) throw new HttpError(400, 'Favourite characters: at most 8.')
  const mains = mainsRaw.map((item) => {
    const entry = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>
    const game = typeof entry.game === 'string' && GAMES.includes(entry.game) ? entry.game : ''
    if (!game) throw new HttpError(400, 'Favourite character: unknown game.')
    return { game, name: text(entry.name, 'Character name', 60, 1), image: picture(entry.image, 'Character picture') }
  })
  const uidsRaw = (body.uids && typeof body.uids === 'object' ? body.uids : {}) as Record<string, unknown>
  const uids: Record<string, string> = {}
  for (const [game, value] of Object.entries(uidsRaw)) {
    if (!GAMES.includes(game)) continue
    const uid = text(value, 'Game ID', 30)
    if (uid && !/^[\w\- #.]+$/.test(uid)) throw new HttpError(400, 'Game ID: letters, numbers, - _ # . only.')
    if (uid) uids[game] = uid
  }
  return { games: [...new Set(games)], mains, uids, status: text(body.status, 'Status', 60) }
}

/**
 * GET  /api/profile?u=<username>  -> public profile, stats and recent posts
 * POST /api/profile { displayName, avatar, cover, bio, accent, profile }  -> updates your own profile
 */
export default handler(async (request) => {
  const db = sql()
  if (request.method === 'GET') {
    const name = new URL(request.url).searchParams.get('u') ?? ''
    const viewer = await currentUser(request)
    const rows = await db`SELECT id, username, role, banned, created_at, display_name, avatar, cover, bio, accent, profile
      FROM users WHERE lower(username) = lower(${name})`
    const user = rows[0]
    if (!user) throw new HttpError(404, 'No such player.')
    const [stats] = await db`SELECT
      (SELECT count(*)::int FROM guides WHERE user_id = ${user.id} AND NOT hidden AND kind = 'build') AS builds,
      (SELECT count(*)::int FROM guides WHERE user_id = ${user.id} AND NOT hidden AND kind = 'team') AS teams,
      (SELECT coalesce(sum(score), 0)::int FROM guides WHERE user_id = ${user.id} AND NOT hidden) AS likes,
      (SELECT count(*)::int FROM forum_threads WHERE user_id = ${user.id} AND NOT hidden) AS threads,
      (SELECT count(*)::int FROM forum_posts WHERE user_id = ${user.id} AND NOT hidden) AS posts`
    const guides = await db`SELECT id, kind, game, title, character, score, created_at FROM guides
      WHERE user_id = ${user.id} AND NOT hidden ORDER BY created_at DESC LIMIT 12`
    const threads = await db`SELECT id, game, title, reply_count, created_at FROM forum_threads
      WHERE user_id = ${user.id} AND NOT hidden ORDER BY created_at DESC LIMIT 8`
    return json({
      profile: {
        username: user.username, role: user.role === 'admin' || user.role === 'moderator' ? user.role : 'member',
        banned: user.banned, joined: user.created_at,
        displayName: user.display_name, avatar: user.avatar, cover: user.cover, bio: user.bio, accent: user.accent,
        ...cleanStored(user.profile),
        mine: viewer?.id === user.id,
      },
      stats, guides, threads,
    })
  }
  if (request.method !== 'POST') throw new HttpError(405, 'Method not allowed.')
  const user = await requireUser(request)
  const body = await readBody(request)
  const accent = typeof body.accent === 'string' && ACCENTS.includes(body.accent) ? body.accent : ''
  const profile = cleanProfile(body.profile)
  await db`UPDATE users SET
    display_name = ${text(body.displayName, 'Display name', 30)},
    avatar = ${picture(body.avatar, 'Avatar')},
    cover = ${picture(body.cover, 'Cover')},
    bio = ${text(body.bio, 'Bio', 400)},
    accent = ${accent},
    profile = ${JSON.stringify(profile)}::jsonb
    WHERE id = ${user.id}`
  return json({ ok: true })
})

function cleanStored(raw: unknown): Profile {
  try { return cleanProfile(raw) } catch { return { games: [], mains: [], uids: {}, status: '' } }
}
