import { HttpError, sql } from './_db.js'
import type { User } from './_auth.js'

/** Trims and length-checks user text. Text is always shown as plain text, never as HTML. */
export function text(value: unknown, field: string, max: number, min = 0): string {
  const result = typeof value === 'string' ? value.replace(/\r\n/g, '\n').replace(/\n{4,}/g, '\n\n\n').trim() : ''
  if (result.length < min) throw new HttpError(400, min <= 1 ? `${field} is required.` : `${field}: at least ${min} characters.`)
  if (result.length > max) throw new HttpError(400, `${field} is too long (max ${max} characters).`)
  return result
}

export function list(value: unknown, field: string, maxItems: number, maxLength = 60): string[] {
  const raw = Array.isArray(value) ? value : typeof value === 'string' ? value.split(/\n|,/) : []
  const result = raw.map((item) => (typeof item === 'string' ? item.trim() : '')).filter(Boolean)
  if (result.length > maxItems) throw new HttpError(400, `${field}: at most ${maxItems} entries.`)
  if (result.some((item) => item.length > maxLength)) throw new HttpError(400, `${field}: an entry is too long.`)
  return result
}

export function id(value: unknown): number {
  const result = Number(value)
  if (!Number.isInteger(result) || result < 1) throw new HttpError(400, 'Invalid id.')
  return result
}

/** Limits how much one member can post per hour (staff are not limited). */
export async function postLimit(user: User, table: 'guides' | 'forum_threads' | 'forum_posts', perHour: number) {
  if (user.role !== 'member') return
  const db = sql()
  const rows = (table === 'guides'
    ? await db`SELECT count(*)::int AS n FROM guides WHERE user_id = ${user.id} AND created_at > now() - interval '1 hour'`
    : table === 'forum_threads'
      ? await db`SELECT count(*)::int AS n FROM forum_threads WHERE user_id = ${user.id} AND created_at > now() - interval '1 hour'`
      : await db`SELECT count(*)::int AS n FROM forum_posts WHERE user_id = ${user.id} AND created_at > now() - interval '1 hour'`) as { n: number }[]
  if ((rows[0]?.n ?? 0) >= perHour) throw new HttpError(429, 'You are posting too fast. Try again later.')
}

export async function report(user: User, targetType: string, targetId: number, reason: unknown) {
  if (!['guide', 'thread', 'post'].includes(targetType)) throw new HttpError(400, 'Invalid report.')
  await sql()`INSERT INTO reports (user_id, target_type, target_id, reason)
    VALUES (${user.id}, ${targetType}, ${targetId}, ${text(reason, 'Reason', 300, 3)}) ON CONFLICT DO NOTHING`
}

export const PAGE = 30
