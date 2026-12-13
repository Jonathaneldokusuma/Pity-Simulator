import { HttpError } from './_db.js'
import { SLUGS } from './_parse.js'

export type BannerData = {
  id: string
  name: string
  version: string
  phase: number
  startAt: string
  imageUrl: string
  collab: boolean
  category?: string
  featured?: string[]
  fourStars?: string[]
  art?: string
  portrait?: string
}

export const GAMES = Object.keys(SLUGS)
const CATEGORIES = ['', 'weapon', 'chronicled', 'limited', 'standard']

export function checkGame(value: unknown): string {
  if (typeof value !== 'string' || !GAMES.includes(value)) throw new HttpError(400, 'Unknown game.')
  return value
}

function text(value: unknown, field: string, max: number, required = false): string {
  const result = typeof value === 'string' ? value.trim() : ''
  if (required && !result) throw new HttpError(400, `${field} is required.`)
  if (result.length > max) throw new HttpError(400, `${field} is too long (max ${max}).`)
  return result
}

function imageUrl(value: unknown, field: string, required = false): string {
  const url = text(value, field, 500, required)
  if (!url) return ''
  let parsed: URL
  try { parsed = new URL(url) } catch { throw new HttpError(400, `${field} must be a link.`) }
  if (parsed.protocol !== 'https:') throw new HttpError(400, `${field} must start with https://`)
  return parsed.toString()
}

function names(value: unknown, field: string): string[] {
  if (value === undefined || value === null || value === '') return []
  const list = Array.isArray(value) ? value : String(value).split(',')
  const result = list.map((item) => (typeof item === 'string' ? item.trim() : '')).filter(Boolean)
  if (result.length > 12) throw new HttpError(400, `${field}: at most 12 names.`)
  if (result.some((item) => item.length > 60)) throw new HttpError(400, `${field}: a name is too long.`)
  return result
}

/** Validates and normalises a banner sent by a user. */
export function cleanBanner(input: unknown, id: string): BannerData {
  if (!input || typeof input !== 'object') throw new HttpError(400, 'Banner data is missing.')
  const raw = input as Record<string, unknown>
  const startAt = text(raw.startAt, 'Start date', 40, true)
  if (!Number.isFinite(Date.parse(startAt.replace(' CST', '+08:00').replace(' UTC', 'Z').replace(' ', 'T')))) {
    throw new HttpError(400, 'Start date must look like 2026-12-13 or 2026-12-13 10:00 UTC.')
  }
  const category = text(raw.category, 'Category', 20)
  if (!CATEGORIES.includes(category)) throw new HttpError(400, 'Unknown category.')
  const phase = Number(raw.phase ?? 1)
  if (!Number.isInteger(phase) || phase < 0 || phase > 9) throw new HttpError(400, 'Phase must be 0–9.')
  const banner: BannerData = {
    id,
    name: text(raw.name, 'Name', 80, true),
    version: text(raw.version, 'Version', 20, true),
    phase,
    startAt,
    imageUrl: imageUrl(raw.imageUrl, 'Icon image', true),
    collab: raw.collab === true,
  }
  if (category) banner.category = category
  const featured = names(raw.featured, 'Featured')
  if (featured.length) banner.featured = featured
  const fourStars = names(raw.fourStars, 'Rate-up 4★')
  if (fourStars.length) banner.fourStars = fourStars
  const art = imageUrl(raw.art, 'Banner art')
  if (art) banner.art = art
  const portrait = imageUrl(raw.portrait, 'Portrait')
  if (portrait) banner.portrait = portrait
  return banner
}

export function checkBannerId(value: unknown): string {
  if (typeof value !== 'string' || !/^[\w.:-]{1,120}$/.test(value)) throw new HttpError(400, 'Invalid banner id.')
  return value
}
