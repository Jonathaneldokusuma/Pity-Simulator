import { effectiveRole, requireStaff } from './_auth.js'
import { checkBannerId, checkGame, cleanBanner } from './_banner.js'
import { handler, HttpError, json, readBody, sql } from './_db.js'

export const config = { runtime: 'edge' }

type EditRow = { id: number; game: string; banner_id: string; action: string; data: unknown; status: string }

/**
 * Admin panel API (admins and moderators).
 * GET  /api/admin?view=queue|history|users|overrides
 * POST /api/admin { action: 'approve' | 'reject', editId, reviewNote?, banner? }  banner lets the admin fix it before approving
 * POST /api/admin { action: 'set-banner', game, bannerId?, banner }               direct edit or add
 * POST /api/admin { action: 'remove-banner', game, bannerId }                     hide a banner
 * POST /api/admin { action: 'revert', game, bannerId }                            drop an override
 * POST /api/admin { action: 'ban' | 'unban', userId }
 * POST /api/admin { action: 'set-role', userId, role }                            admin only
 */
export default handler(async (request) => {
  const staff = await requireStaff(request)
  const db = sql()

  if (request.method === 'GET') {
    const view = new URL(request.url).searchParams.get('view') ?? 'queue'
    if (view === 'queue' || view === 'history') {
      const pending = view === 'queue'
      const edits = await db`
        SELECT e.id, e.game, e.banner_id, e.action, e.data, e.note, e.status, e.review_note, e.created_at, e.reviewed_at,
               u.username, u.banned AS user_banned, u.id AS user_id, r.username AS reviewer
        FROM banner_edits e JOIN users u ON u.id = e.user_id LEFT JOIN users r ON r.id = e.reviewer_id
        WHERE (e.status = 'pending') = ${pending}
        ORDER BY CASE WHEN ${pending} THEN e.created_at END ASC, e.created_at DESC LIMIT 200`
      return json({ edits })
    }
    if (view === 'users') {
      const users = await db`
        SELECT u.id, u.username, u.role, u.banned, u.created_at,
          (SELECT count(*)::int FROM banner_edits e WHERE e.user_id = u.id) AS edits,
          (SELECT count(*)::int FROM banner_edits e WHERE e.user_id = u.id AND e.status = 'approved') AS approved
        FROM users u ORDER BY u.created_at DESC LIMIT 500` as { username: string; role: string }[]
      return json({ users: users.map((row) => ({ ...row, role: effectiveRole(row.username, row.role) })) })
    }
    if (view === 'reports') {
      const reports = await db`
        SELECT r.id, r.target_type, r.target_id, r.reason, r.created_at, u.username AS reporter,
          CASE r.target_type
            WHEN 'guide' THEN (SELECT json_build_object('title', g.title, 'body', left(g.body, 400), 'author', a.username, 'authorId', a.id, 'hidden', g.hidden, 'game', g.game) FROM guides g JOIN users a ON a.id = g.user_id WHERE g.id = r.target_id)
            WHEN 'thread' THEN (SELECT json_build_object('title', t.title, 'body', left(t.body, 400), 'author', a.username, 'authorId', a.id, 'hidden', t.hidden, 'game', t.game) FROM forum_threads t JOIN users a ON a.id = t.user_id WHERE t.id = r.target_id)
            ELSE (SELECT json_build_object('title', 'Reply in: ' || t.title, 'body', left(p.body, 400), 'author', a.username, 'authorId', a.id, 'hidden', p.hidden, 'threadId', t.id) FROM forum_posts p JOIN users a ON a.id = p.user_id JOIN forum_threads t ON t.id = p.thread_id WHERE p.id = r.target_id)
          END AS target
        FROM reports r JOIN users u ON u.id = r.user_id
        WHERE NOT r.resolved ORDER BY r.created_at ASC LIMIT 200`
      return json({ reports })
    }
    if (view === 'overrides') {
      const overrides = await db`SELECT game, banner_id, data, deleted, updated_at FROM banner_overrides ORDER BY updated_at DESC LIMIT 500`
      return json({ overrides })
    }
    throw new HttpError(400, 'Unknown view.')
  }
  if (request.method !== 'POST') throw new HttpError(405, 'Method not allowed.')

  const body = await readBody(request)
  const reviewNote = typeof body.reviewNote === 'string' ? body.reviewNote.trim().slice(0, 500) : ''

  switch (body.action) {
    case 'approve':
    case 'reject': {
      const editId = Number(body.editId)
      const rows = (await db`SELECT id, game, banner_id, action, data, status FROM banner_edits WHERE id = ${editId}`) as EditRow[]
      const edit = rows[0]
      if (!edit) throw new HttpError(404, 'Suggestion not found.')
      if (edit.status !== 'pending') throw new HttpError(409, 'Already reviewed.')
      if (body.action === 'approve') {
        if (edit.action === 'delete') {
          await upsert(edit.game, edit.banner_id, {}, true, edit.id)
        } else {
          const banner = cleanBanner(body.banner ?? edit.data, edit.banner_id)
          await upsert(edit.game, edit.banner_id, banner, false, edit.id)
        }
      }
      await db`UPDATE banner_edits SET status = ${body.action === 'approve' ? 'approved' : 'rejected'},
        reviewer_id = ${staff.id}, review_note = ${reviewNote}, reviewed_at = now() WHERE id = ${edit.id}`
      return json({ ok: true })
    }
    case 'set-banner': {
      const game = checkGame(body.game)
      const bannerId = body.bannerId ? checkBannerId(body.bannerId) : `community-${game}-${crypto.randomUUID().slice(0, 8)}`
      const banner = cleanBanner(body.banner, bannerId)
      await upsert(game, bannerId, banner, false, null)
      return json({ ok: true, bannerId })
    }
    case 'remove-banner': {
      await upsert(checkGame(body.game), checkBannerId(body.bannerId), {}, true, null)
      return json({ ok: true })
    }
    case 'revert': {
      await db`DELETE FROM banner_overrides WHERE game = ${checkGame(body.game)} AND banner_id = ${checkBannerId(body.bannerId)}`
      return json({ ok: true })
    }
    case 'resolve-report': {
      await db`UPDATE reports SET resolved = true WHERE id = ${Number(body.reportId)}`
      return json({ ok: true })
    }
    case 'hide':
    case 'unhide': {
      const hidden = body.action === 'hide'
      const targetId = Number(body.id)
      if (body.type === 'guide') await db`UPDATE guides SET hidden = ${hidden} WHERE id = ${targetId}`
      else if (body.type === 'thread') await db`UPDATE forum_threads SET hidden = ${hidden} WHERE id = ${targetId}`
      else if (body.type === 'post') await db`UPDATE forum_posts SET hidden = ${hidden} WHERE id = ${targetId}`
      else throw new HttpError(400, 'Unknown type.')
      if (hidden) await db`UPDATE reports SET resolved = true WHERE target_type = ${String(body.type)} AND target_id = ${targetId}`
      return json({ ok: true })
    }
    case 'feature': {
      await db`UPDATE guides SET featured = ${body.value === true} WHERE id = ${Number(body.id)}`
      return json({ ok: true })
    }
    case 'pin':
    case 'lock': {
      const value = body.value === true
      if (body.action === 'pin') await db`UPDATE forum_threads SET pinned = ${value} WHERE id = ${Number(body.id)}`
      else await db`UPDATE forum_threads SET locked = ${value} WHERE id = ${Number(body.id)}`
      return json({ ok: true })
    }
    case 'ban':
    case 'unban': {
      const userId = Number(body.userId)
      if (userId === staff.id) throw new HttpError(400, 'You cannot ban yourself.')
      const target = (await db`SELECT role FROM users WHERE id = ${userId}`) as { role: string }[]
      if (!target[0]) throw new HttpError(404, 'User not found.')
      if (target[0].role !== 'member' && staff.role !== 'admin') throw new HttpError(403, 'Only admins can ban staff.')
      await db`UPDATE users SET banned = ${body.action === 'ban'} WHERE id = ${userId}`
      if (body.action === 'ban') {
        await db`DELETE FROM sessions WHERE user_id = ${userId}`
        await db`UPDATE banner_edits SET status = 'rejected', reviewer_id = ${staff.id}, review_note = 'User banned', reviewed_at = now()
          WHERE user_id = ${userId} AND status = 'pending'`
      }
      return json({ ok: true })
    }
    case 'set-role': {
      if (staff.role !== 'admin') throw new HttpError(403, 'Only admins can change roles.')
      const role = body.role === 'moderator' ? 'moderator' : 'member'
      await db`UPDATE users SET role = ${role} WHERE id = ${Number(body.userId)}`
      return json({ ok: true })
    }
    default:
      throw new HttpError(400, 'Unknown action.')
  }

  async function upsert(game: string, bannerId: string, data: object, deleted: boolean, editId: number | null) {
    await db`
      INSERT INTO banner_overrides (game, banner_id, data, deleted, edit_id, updated_at)
      VALUES (${game}, ${bannerId}, ${JSON.stringify(data)}, ${deleted}, ${editId}, now())
      ON CONFLICT (game, banner_id) DO UPDATE SET data = EXCLUDED.data, deleted = EXCLUDED.deleted,
        edit_id = EXCLUDED.edit_id, updated_at = now()`
  }
})
