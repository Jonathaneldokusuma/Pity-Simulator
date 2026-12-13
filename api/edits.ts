import { requireUser } from './_auth.js'
import { checkBannerId, checkGame, cleanBanner } from './_banner.js'
import { handler, HttpError, json, readBody, sql } from './_db.js'

export const config = { runtime: 'edge' }

/**
 * Community suggestions. Every edit waits for an admin to approve it.
 * GET  /api/edits                         -> the signed-in user's own suggestions
 * POST /api/edits { game, action: 'add', banner, note }
 * POST /api/edits { game, action: 'edit', bannerId, banner, note }
 * POST /api/edits { game, action: 'delete', bannerId, note }
 */
export default handler(async (request) => {
  const user = await requireUser(request)
  const db = sql()

  if (request.method === 'GET') {
    const edits = await db`
      SELECT id, game, banner_id, action, data, note, status, review_note, created_at, reviewed_at
      FROM banner_edits WHERE user_id = ${user.id} ORDER BY created_at DESC LIMIT 100`
    return json({ edits })
  }
  if (request.method !== 'POST') throw new HttpError(405, 'Method not allowed.')

  const body = await readBody(request)
  const game = checkGame(body.game)
  const action = body.action
  const note = typeof body.note === 'string' ? body.note.trim().slice(0, 500) : ''

  const pending = (await db`SELECT count(*)::int AS n FROM banner_edits WHERE user_id = ${user.id} AND status = 'pending'`) as { n: number }[]
  if ((pending[0]?.n ?? 0) >= 30 && user.role === 'member') throw new HttpError(429, 'You have 30 suggestions waiting for review. Wait for some to be reviewed first.')

  let bannerId: string
  let data: object
  if (action === 'add') {
    bannerId = `community-${game}-${crypto.randomUUID().slice(0, 8)}`
    data = cleanBanner(body.banner, bannerId)
  } else if (action === 'edit') {
    bannerId = checkBannerId(body.bannerId)
    data = cleanBanner(body.banner, bannerId)
  } else if (action === 'delete') {
    bannerId = checkBannerId(body.bannerId)
    data = {}
  } else {
    throw new HttpError(400, 'Unknown action.')
  }

  const rows = await db`
    INSERT INTO banner_edits (user_id, game, banner_id, action, data, note)
    VALUES (${user.id}, ${game}, ${bannerId}, ${action}, ${JSON.stringify(data)}, ${note})
    RETURNING id, status`
  return json({ edit: (rows as Record<string, unknown>[])[0] }, 201)
})
