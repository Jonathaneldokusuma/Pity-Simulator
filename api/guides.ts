import { currentUser, requireUser } from './_auth.js'
import { checkGame } from './_banner.js'
import { id, list, PAGE, postLimit, report, text } from './_content.js'
import { handler, HttpError, json, readBody, sql } from './_db.js'

export const config = { runtime: 'edge' }

type Kind = 'build' | 'team'

/**
 * Character builds and team comps written by the community.
 * GET  /api/guides?kind=build&game=hsr[&q=acheron][&sort=top|new][&page=0]
 * GET  /api/guides?id=12
 * POST /api/guides { action: 'create', kind, game, ... } | { action: 'update', id, ... }
 *                  { action: 'delete', id } | { action: 'vote', id, value: 1 | -1 | 0 } | { action: 'report', id, reason }
 */
export default handler(async (request) => {
  const db = sql()
  if (request.method === 'GET') {
    const params = new URL(request.url).searchParams
    const viewer = await currentUser(request)
    const staff = viewer && viewer.role !== 'member'
    if (params.get('id')) {
      const rows = await db`
        SELECT g.*, u.username, (SELECT value FROM guide_votes v WHERE v.guide_id = g.id AND v.user_id = ${viewer?.id ?? 0}) AS my_vote
        FROM guides g JOIN users u ON u.id = g.user_id
        WHERE g.id = ${id(params.get('id'))} AND (NOT g.hidden OR ${Boolean(staff)})`
      if (!rows[0]) throw new HttpError(404, 'Guide not found.')
      return json({ guide: rows[0] })
    }
    // Which characters use each gear set / weapon, counted from published builds.
    if (params.get('usage') === 'sets' || params.get('usage') === 'weapons') {
      const game = checkGame(params.get('game'))
      const rows = params.get('usage') === 'sets'
        ? await db`
          SELECT item, count(*)::int AS builds, array_agg(DISTINCT g.character) AS characters
          FROM guides g, jsonb_array_elements_text(g.data->'sets') AS item
          WHERE g.game = ${game} AND g.kind = 'build' AND NOT g.hidden
          GROUP BY item ORDER BY builds DESC LIMIT 500`
        : await db`
          SELECT item, count(*)::int AS builds, array_agg(DISTINCT g.character) AS characters
          FROM guides g, jsonb_array_elements_text(g.data->'weapons') AS item
          WHERE g.game = ${game} AND g.kind = 'build' AND NOT g.hidden
          GROUP BY item ORDER BY builds DESC LIMIT 1000`
      return json({ usage: rows }, 200, { 'cache-control': 'public, s-maxage=60, stale-while-revalidate=600' })
    }
    const kind = params.get('kind') === 'team' ? 'team' : 'build'
    const game = checkGame(params.get('game'))
    const q = `%${(params.get('q') ?? '').trim().slice(0, 60).replace(/[%_\\]/g, (char) => `\\${char}`)}%`
    const page = Math.max(0, Math.min(100, Number(params.get('page')) || 0))
    const item = (params.get('item') ?? '').slice(0, 120)
    const top = params.get('sort') !== 'new'
    const guides = await db`
      SELECT g.id, g.kind, g.game, g.title, g.character, g.members, g.score, g.featured, g.created_at, g.updated_at, u.username
      FROM guides g JOIN users u ON u.id = g.user_id
      WHERE g.game = ${game} AND g.kind = ${kind} AND NOT g.hidden
        AND (g.title ILIKE ${q} OR g.character ILIKE ${q} OR g.members::text ILIKE ${q})
        AND (${item} = '' OR g.data->'sets' ? ${item} OR g.data->'weapons' ? ${item})
      ORDER BY g.featured DESC, CASE WHEN ${top} THEN g.score ELSE 0 END DESC, g.created_at DESC
      LIMIT ${PAGE + 1} OFFSET ${page * PAGE}`
    return json({ guides: guides.slice(0, PAGE), more: guides.length > PAGE })
  }

  const user = await requireUser(request)
  const body = await readBody(request)

  if (body.action === 'create' || body.action === 'update') {
    let kind: Kind
    let game: string
    if (body.action === 'update') {
      const rows = (await db`SELECT user_id, kind, game FROM guides WHERE id = ${id(body.id)}`) as { user_id: number; kind: Kind; game: string }[]
      if (!rows[0]) throw new HttpError(404, 'Guide not found.')
      if (rows[0].user_id !== user.id && user.role === 'member') throw new HttpError(403, 'You can only edit your own guides.')
      kind = rows[0].kind
      game = rows[0].game
    } else {
      await postLimit(user, 'guides', 10)
      kind = body.kind === 'team' ? 'team' : 'build'
      game = checkGame(body.game)
    }
    const title = text(body.title, 'Title', 100, 3)
    const notes = text(body.body, 'Notes', 8000)
    let character = ''
    let members: { name: string; role: string }[] = []
    let data: Record<string, unknown>
    if (kind === 'build') {
      character = text(body.character, 'Character', 60, 1)
      data = {
        role: text((body.data as Record<string, unknown> | undefined)?.role, 'Role', 40),
        weapons: list((body.data as Record<string, unknown> | undefined)?.weapons, 'Weapons', 8, 80),
        sets: list((body.data as Record<string, unknown> | undefined)?.sets, 'Sets', 8, 120),
        extras: list((body.data as Record<string, unknown> | undefined)?.extras, 'Extras', 8, 80),
        mainStats: text((body.data as Record<string, unknown> | undefined)?.mainStats, 'Main stats', 300),
        substats: text((body.data as Record<string, unknown> | undefined)?.substats, 'Substats', 300),
        skills: text((body.data as Record<string, unknown> | undefined)?.skills, 'Skill priority', 300),
      }
    } else {
      const raw = Array.isArray(body.members) ? body.members : []
      members = raw.slice(0, 7).map((member) => {
        const entry = (member && typeof member === 'object' ? member : {}) as Record<string, unknown>
        return { name: text(entry.name, 'Member name', 60), role: text(entry.role, 'Member role', 40) }
      }).filter((member) => member.name)
      if (members.length < 2 || members.length > 6) throw new HttpError(400, 'A team needs 2 to 6 members.')
      data = { alternatives: text((body.data as Record<string, unknown> | undefined)?.alternatives, 'Alternatives', 600) }
    }
    if (body.action === 'create') {
      const rows = (await db`
        INSERT INTO guides (kind, game, user_id, title, character, members, data, body)
        VALUES (${kind}, ${game}, ${user.id}, ${title}, ${character}, ${JSON.stringify(members)}, ${JSON.stringify(data)}, ${notes})
        RETURNING id`) as { id: number }[]
      return json({ id: rows[0].id }, 201)
    }
    await db`UPDATE guides SET title = ${title}, character = ${character}, members = ${JSON.stringify(members)},
      data = ${JSON.stringify(data)}, body = ${notes}, updated_at = now() WHERE id = ${id(body.id)}`
    return json({ id: id(body.id) })
  }

  if (body.action === 'delete') {
    const rows = (await db`SELECT user_id FROM guides WHERE id = ${id(body.id)}`) as { user_id: number }[]
    if (!rows[0]) throw new HttpError(404, 'Guide not found.')
    if (rows[0].user_id !== user.id && user.role === 'member') throw new HttpError(403, 'You can only delete your own guides.')
    await db`DELETE FROM guides WHERE id = ${id(body.id)}`
    return json({ ok: true })
  }

  if (body.action === 'vote') {
    const guideId = id(body.id)
    const value = body.value === 1 ? 1 : body.value === -1 ? -1 : 0
    const exists = await db`SELECT 1 FROM guides WHERE id = ${guideId} AND NOT hidden`
    if (!exists[0]) throw new HttpError(404, 'Guide not found.')
    if (value === 0) await db`DELETE FROM guide_votes WHERE guide_id = ${guideId} AND user_id = ${user.id}`
    else await db`INSERT INTO guide_votes (guide_id, user_id, value) VALUES (${guideId}, ${user.id}, ${value})
      ON CONFLICT (guide_id, user_id) DO UPDATE SET value = EXCLUDED.value`
    const rows = (await db`UPDATE guides SET score = (SELECT coalesce(sum(value), 0) FROM guide_votes WHERE guide_id = ${guideId})
      WHERE id = ${guideId} RETURNING score`) as { score: number }[]
    return json({ score: rows[0]?.score ?? 0, myVote: value })
  }

  if (body.action === 'report') {
    await report(user, 'guide', id(body.id), body.reason)
    return json({ ok: true })
  }

  throw new HttpError(400, 'Unknown action.')
})
