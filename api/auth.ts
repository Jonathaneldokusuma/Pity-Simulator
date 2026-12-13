import {
  checkThrottle, clearedCookie, clientIp, createSession, currentUser, destroySession,
  effectiveRole, hashPassword, isAdminName, newSalt, passwordProblem, recordFailure, safeEqual,
} from './_auth.js'
import { handler, HttpError, json, readBody, sql } from './_db.js'

export const config = { runtime: 'edge' }

const USERNAME = /^[a-zA-Z0-9_]{3,20}$/

/**
 * GET  /api/auth                      -> { user }
 * POST /api/auth { action: 'register' | 'login', username, password }
 * POST /api/auth { action: 'logout' }
 */
export default handler(async (request) => {
  if (request.method === 'GET') return json({ user: await currentUser(request) })
  if (request.method !== 'POST') throw new HttpError(405, 'Method not allowed.')

  const body = await readBody(request)
  const action = body.action

  if (action === 'logout') {
    await destroySession(request)
    return json({ user: null }, 200, { 'set-cookie': clearedCookie() })
  }

  const username = typeof body.username === 'string' ? body.username.trim() : ''
  const password = typeof body.password === 'string' ? body.password : ''
  const ip = clientIp(request)

  if (action === 'register') {
    if (!USERNAME.test(username)) throw new HttpError(400, 'Username: 3–20 letters, numbers or _.')
    const problem = passwordProblem(username, password)
    if (problem) throw new HttpError(400, problem)
    await checkThrottle(`register:${ip}`)
    // Admin names are reserved: registering one needs the setup code kept in Vercel's settings.
    if (isAdminName(username)) {
      const code = typeof body.setupCode === 'string' ? body.setupCode : ''
      const expected = process.env.ADMIN_SETUP_CODE ?? ''
      if (!expected || !safeEqual(code, expected)) {
        await recordFailure(`register:${ip}`)
        throw new HttpError(403, 'That username is reserved.')
      }
    }
    const salt = newSalt()
    const rows = (await sql()`
      INSERT INTO users (username, pass_hash, salt) VALUES (${username}, ${await hashPassword(password, salt)}, ${salt})
      ON CONFLICT DO NOTHING RETURNING id, username, role, banned`) as { id: number; username: string; role: string; banned: boolean }[]
    // Count every registration so one address cannot create accounts in bulk.
    await recordFailure(`register:${ip}`)
    if (!rows[0]) throw new HttpError(409, 'That username is taken.')
    const user = { ...rows[0], role: effectiveRole(rows[0].username, rows[0].role) }
    return json({ user }, 201, { 'set-cookie': await createSession(user.id) })
  }

  if (action === 'login') {
    const key = `login:${username.toLowerCase()}`
    await checkThrottle(key)
    await checkThrottle(`login-ip:${ip}`)
    const rows = (await sql()`SELECT id, username, role, banned, pass_hash, salt FROM users WHERE lower(username) = lower(${username})`) as
      { id: number; username: string; role: string; banned: boolean; pass_hash: string; salt: string }[]
    const row = rows[0]
    const hash = await hashPassword(password, row?.salt ?? 'no-such-user')
    if (!row || !safeEqual(hash, row.pass_hash)) {
      await recordFailure(key)
      await recordFailure(`login-ip:${ip}`)
      throw new HttpError(401, 'Wrong username or password.')
    }
    if (row.banned) throw new HttpError(403, 'This account is banned.')
    const user = { id: row.id, username: row.username, role: effectiveRole(row.username, row.role), banned: false }
    return json({ user }, 200, { 'set-cookie': await createSession(user.id) })
  }

  throw new HttpError(400, 'Unknown action.')
})
