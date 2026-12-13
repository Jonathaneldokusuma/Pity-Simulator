import { currentUser, requireUser } from './_auth.js'
import { GAMES } from './_banner.js'
import { id, PAGE, postLimit, report, text } from './_content.js'
import { handler, HttpError, json, readBody, sql } from './_db.js'

export const config = { runtime: 'edge' }

function forumGame(value: unknown): string {
  if (value === 'general' || (typeof value === 'string' && GAMES.includes(value))) return value as string
  throw new HttpError(400, 'Unknown board.')
}

/**
 * Community forum. Boards: 'general' plus one per game.
 * GET  /api/forum?game=general[&page=0][&q=]   thread list
 * GET  /api/forum?thread=5[&page=0]            a thread with its replies
 * POST /api/forum { action: 'thread', game, title, body }
 *                 { action: 'reply', threadId, body }
 *                 { action: 'edit-post', postId, body } | { action: 'delete-post', postId }
 *                 { action: 'delete-thread', threadId }
 *                 { action: 'report', type: 'thread' | 'post', id, reason }
 */
export default handler(async (request) => {
  const db = sql()

  if (request.method === 'GET') {
    const params = new URL(request.url).searchParams
    const viewer = await currentUser(request)
    const staff = Boolean(viewer && viewer.role !== 'member')
    const page = Math.max(0, Math.min(500, Number(params.get('page')) || 0))

    if (params.get('thread')) {
      const threadId = id(params.get('thread'))
      const threads = await db`
        SELECT t.*, u.username FROM forum_threads t JOIN users u ON u.id = t.user_id
        WHERE t.id = ${threadId} AND (NOT t.hidden OR ${staff})`
      if (!threads[0]) throw new HttpError(404, 'Thread not found.')
      const posts = await db`
        SELECT p.id, p.user_id, p.body, p.hidden, p.created_at, p.edited_at, u.username
        FROM forum_posts p JOIN users u ON u.id = p.user_id
        WHERE p.thread_id = ${threadId} AND (NOT p.hidden OR ${staff})
        ORDER BY p.created_at ASC LIMIT ${PAGE + 1} OFFSET ${page * PAGE}`
      return json({ thread: threads[0], posts: posts.slice(0, PAGE), more: posts.length > PAGE })
    }

    const game = forumGame(params.get('game') ?? 'general')
    const q = `%${(params.get('q') ?? '').trim().slice(0, 60).replace(/[%_\\]/g, (char) => `\\${char}`)}%`
    const threads = await db`
      SELECT t.id, t.game, t.title, t.reply_count, t.pinned, t.locked, t.created_at, t.last_post_at, u.username
      FROM forum_threads t JOIN users u ON u.id = t.user_id
      WHERE t.game = ${game} AND NOT t.hidden AND (t.title ILIKE ${q} OR t.body ILIKE ${q})
      ORDER BY t.pinned DESC, t.last_post_at DESC LIMIT ${PAGE + 1} OFFSET ${page * PAGE}`
    return json({ threads: threads.slice(0, PAGE), more: threads.length > PAGE })
  }

  const user = await requireUser(request)
  const body = await readBody(request)

  switch (body.action) {
    case 'thread': {
      await postLimit(user, 'forum_threads', 5)
      const rows = (await db`
        INSERT INTO forum_threads (game, user_id, title, body)
        VALUES (${forumGame(body.game)}, ${user.id}, ${text(body.title, 'Title', 120, 3)}, ${text(body.body, 'Post', 10000, 1)})
        RETURNING id`) as { id: number }[]
      return json({ id: rows[0].id }, 201)
    }
    case 'reply': {
      await postLimit(user, 'forum_posts', 30)
      const threadId = id(body.threadId)
      const threads = (await db`SELECT locked, hidden FROM forum_threads WHERE id = ${threadId}`) as { locked: boolean; hidden: boolean }[]
      if (!threads[0] || threads[0].hidden) throw new HttpError(404, 'Thread not found.')
      if (threads[0].locked && user.role === 'member') throw new HttpError(403, 'This thread is locked.')
      const rows = (await db`INSERT INTO forum_posts (thread_id, user_id, body) VALUES (${threadId}, ${user.id}, ${text(body.body, 'Reply', 10000, 1)}) RETURNING id`) as { id: number }[]
      await db`UPDATE forum_threads SET reply_count = reply_count + 1, last_post_at = now() WHERE id = ${threadId}`
      return json({ id: rows[0].id }, 201)
    }
    case 'edit-post': {
      const postId = id(body.postId)
      const rows = (await db`SELECT user_id FROM forum_posts WHERE id = ${postId}`) as { user_id: number }[]
      if (!rows[0]) throw new HttpError(404, 'Post not found.')
      if (rows[0].user_id !== user.id) throw new HttpError(403, 'You can only edit your own posts.')
      await db`UPDATE forum_posts SET body = ${text(body.body, 'Reply', 10000, 1)}, edited_at = now() WHERE id = ${postId}`
      return json({ ok: true })
    }
    case 'delete-post': {
      const postId = id(body.postId)
      const rows = (await db`SELECT user_id, thread_id FROM forum_posts WHERE id = ${postId}`) as { user_id: number; thread_id: number }[]
      if (!rows[0]) throw new HttpError(404, 'Post not found.')
      if (rows[0].user_id !== user.id && user.role === 'member') throw new HttpError(403, 'You can only delete your own posts.')
      await db`DELETE FROM forum_posts WHERE id = ${postId}`
      await db`UPDATE forum_threads SET reply_count = greatest(reply_count - 1, 0) WHERE id = ${rows[0].thread_id}`
      return json({ ok: true })
    }
    case 'delete-thread': {
      const threadId = id(body.threadId)
      const rows = (await db`SELECT user_id FROM forum_threads WHERE id = ${threadId}`) as { user_id: number }[]
      if (!rows[0]) throw new HttpError(404, 'Thread not found.')
      if (rows[0].user_id !== user.id && user.role === 'member') throw new HttpError(403, 'You can only delete your own threads.')
      await db`DELETE FROM forum_threads WHERE id = ${threadId}`
      return json({ ok: true })
    }
    case 'report': {
      await report(user, body.type === 'post' ? 'post' : 'thread', id(body.id), body.reason)
      return json({ ok: true })
    }
    default:
      throw new HttpError(400, 'Unknown action.')
  }
})
