import { HttpError, sql } from './_db.js'

export type User = { id: number; username: string; role: 'member' | 'moderator' | 'admin'; banned: boolean; avatar?: string; displayName?: string }

const SESSION_COOKIE = 'pity_session'
const SESSION_DAYS = 30
const PBKDF2_ROUNDS = 210_000

const encoder = new TextEncoder()

function toHex(bytes: ArrayBuffer | Uint8Array): string {
  return [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

function randomHex(length: number): string {
  return toHex(crypto.getRandomValues(new Uint8Array(length)))
}

async function sha256(text: string): Promise<string> {
  return toHex(await crypto.subtle.digest('SHA-256', encoder.encode(text)))
}

export async function hashPassword(password: string, salt: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: encoder.encode(salt), iterations: PBKDF2_ROUNDS },
    key,
    256,
  )
  return toHex(bits)
}

export function newSalt(): string {
  return randomHex(16)
}

/** Constant-time string comparison. */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let index = 0; index < a.length; index += 1) diff |= a.charCodeAt(index) ^ b.charCodeAt(index)
  return diff === 0
}

/** Usernames listed in the ADMIN_USERNAMES env var are always admins. */
function adminNames(): Set<string> {
  return new Set((process.env.ADMIN_USERNAMES ?? '').split(',').map((name) => name.trim().toLowerCase()).filter(Boolean))
}

export function isAdminName(username: string): boolean {
  return adminNames().has(username.toLowerCase())
}

/** Rejects weak passwords. Admin accounts need a longer one. */
export function passwordProblem(username: string, password: string): string | null {
  const min = isAdminName(username) ? 16 : 10
  if (password.length < min) return `Password: at least ${min} characters.`
  if (password.length > 200) return 'Password is too long.'
  if (password.toLowerCase().includes(username.toLowerCase())) return 'Password must not contain your username.'
  if (new Set(password).size < 6) return 'Password is too simple.'
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((pattern) => pattern.test(password)).length
  if (kinds < (min === 16 ? 4 : 2)) {
    return min === 16
      ? 'Admin password: use upper and lower case letters, numbers and symbols.'
      : 'Password: mix letters with numbers or symbols.'
  }
  return null
}

export function effectiveRole(username: string, role: string): User['role'] {
  if (adminNames().has(username.toLowerCase())) return 'admin'
  return role === 'admin' || role === 'moderator' ? role : 'member'
}

export async function createSession(userId: number): Promise<string> {
  const token = randomHex(32)
  const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000)
  await sql()`DELETE FROM sessions WHERE expires_at < now()`
  await sql()`INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (${await sha256(token)}, ${userId}, ${expires.toISOString()})`
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_DAYS * 86_400}`
}

export function clearedCookie(): string {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`
}

function sessionToken(request: Request): string | null {
  const cookie = request.headers.get('cookie') ?? ''
  const match = new RegExp(`(?:^|;\\s*)${SESSION_COOKIE}=([0-9a-f]{64})`).exec(cookie)
  return match ? match[1] : null
}

export async function destroySession(request: Request): Promise<void> {
  const token = sessionToken(request)
  if (token) await sql()`DELETE FROM sessions WHERE token_hash = ${await sha256(token)}`
}

export async function currentUser(request: Request): Promise<User | null> {
  const token = sessionToken(request)
  if (!token) return null
  const rows = (await sql()`
    SELECT u.id, u.username, u.role, u.banned, u.avatar, u.display_name FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ${await sha256(token)} AND s.expires_at > now()`) as { id: number; username: string; role: string; banned: boolean; avatar: string; display_name: string }[]
  const row = rows[0]
  if (!row) return null
  return { id: row.id, username: row.username, role: effectiveRole(row.username, row.role), banned: row.banned, avatar: row.avatar, displayName: row.display_name }
}

export async function requireUser(request: Request): Promise<User> {
  const user = await currentUser(request)
  if (!user) throw new HttpError(401, 'Log in first.')
  if (user.banned) throw new HttpError(403, 'This account is banned.')
  return user
}

export async function requireStaff(request: Request): Promise<User> {
  const user = await requireUser(request)
  if (user.role === 'member') throw new HttpError(403, 'Admins only.')
  return user
}

/** Throttles login and register attempts: 10 failures per key per 15 minutes. */
export async function checkThrottle(key: string): Promise<void> {
  const rows = (await sql()`SELECT count(*)::int AS n FROM auth_failures WHERE key = ${key} AND at > now() - interval '15 minutes'`) as { n: number }[]
  if ((rows[0]?.n ?? 0) >= 10) throw new HttpError(429, 'Too many attempts. Try again in 15 minutes.')
}

export async function recordFailure(key: string): Promise<void> {
  await sql()`INSERT INTO auth_failures (key) VALUES (${key})`
  await sql()`DELETE FROM auth_failures WHERE at < now() - interval '1 day'`
}

export function clientIp(request: Request): string {
  return (request.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown'
}
