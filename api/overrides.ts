import { checkGame } from './_banner.js'
import { handler, json, sql } from './_db.js'

export const config = { runtime: 'edge' }

/** GET /api/overrides?game=hsr -> approved community changes for one game. */
export default handler(async (request) => {
  const game = checkGame(new URL(request.url).searchParams.get('game'))
  const rows = (await sql()`SELECT banner_id, data, deleted FROM banner_overrides WHERE game = ${game}`) as
    { banner_id: string; data: object; deleted: boolean }[]
  return json(
    { overrides: rows.map((row) => ({ id: row.banner_id, deleted: row.deleted, banner: row.deleted ? null : row.data })) },
    200,
    { 'cache-control': 'public, s-maxage=30, stale-while-revalidate=300' },
  )
})
