import gameCovers from './data/gameCovers.json'

export type LiveBanner = {
  id: string
  name: string
  version: string
  phase: number
  startAt: string
  imageUrl: string
  collab: boolean
  category?: string
  featured?: string[]
  art?: string
  fourStars?: string[]
  portrait?: string
}

export type LiveGame =
  | 'genshin' | 'hsr' | 'zzz' | 'wuwa'
  | 'arknights' | 'endfield' | 'nte' | 'ba' | 'nikke' | 'fgo' | 'gf2' | 'p5x' | 'czn'

export const presetToGame: Record<string, LiveGame> = {
  'genshin-character': 'genshin',
  'star-rail-character': 'hsr',
  'zenless-signal': 'zzz',
  'wuwa-convene': 'wuwa',
  arknights: 'arknights',
  endfield: 'endfield',
  nte: 'nte',
  'blue-archive': 'ba',
  nikke: 'nikke',
  fgo: 'fgo',
  gf2: 'gf2',
  p5x: 'p5x',
  czn: 'czn',
}

// One JSON chunk per game, loaded only when that game is opened.
const snapshotModules = import.meta.glob<LiveBanner[]>('./data/snapshots/*.json', { import: 'default' })

type Override = { id: string; deleted: boolean; banner: LiveBanner | null }
const overrideCache = new Map<LiveGame, Promise<Override[]>>()

/** Approved community and admin changes for a game (empty when the database is offline). */
export function fetchOverrides(game: LiveGame): Promise<Override[]> {
  let pending = overrideCache.get(game)
  if (!pending) {
    pending = fetch(`/api/overrides?game=${game}`)
      .then((response) => (response.ok ? response.json() : { overrides: [] }))
      .then((payload: { overrides?: Override[] }) => payload.overrides ?? [])
      .catch(() => [])
    overrideCache.set(game, pending)
  }
  return pending
}

export function forgetOverrides(game?: LiveGame) {
  if (game) overrideCache.delete(game)
  else overrideCache.clear()
}

export async function applyOverrides(game: LiveGame, banners: LiveBanner[]): Promise<LiveBanner[]> {
  const overrides = await fetchOverrides(game)
  if (!overrides.length) return banners
  const byId = new Map(overrides.map((override) => [override.id, override]))
  const result = banners
    .filter((banner) => !byId.get(banner.id)?.deleted)
    .map((banner) => {
      const override = byId.get(banner.id)
      return override?.banner ? { ...banner, ...override.banner, id: banner.id } : banner
    })
  const known = new Set(banners.map((banner) => banner.id))
  for (const override of overrides) {
    if (!override.deleted && override.banner && !known.has(override.id)) result.push({ ...override.banner, id: override.id })
  }
  return result.sort((a, b) => parseStart(b.startAt) - parseStart(a.startAt))
}

export async function loadSnapshot(game: LiveGame): Promise<LiveBanner[]> {
  const load = snapshotModules[`./data/snapshots/${game}.json`]
  return applyOverrides(game, load ? await load() : [])
}

/** Fetches fresh banner history from the /api/banners serverless proxy. */
export async function fetchLiveBanners(game: LiveGame, signal?: AbortSignal): Promise<LiveBanner[]> {
  const response = await fetch(`/api/banners?game=${game}`, { signal })
  if (!response.ok) throw new Error(`banners ${game}: ${response.status}`)
  const payload = (await response.json()) as { banners?: LiveBanner[] }
  if (!Array.isArray(payload.banners) || payload.banners.length === 0) throw new Error('empty payload')
  return applyOverrides(game, payload.banners)
}

function parseStart(startAt: string) {
  return Date.parse(startAt.replace(' CST', '+08:00').replace(' UTC', 'Z').replace(' ', 'T'))
}

export function isUpcoming(banner: { startAt?: string }) {
  if (!banner.startAt) return false
  const time = parseStart(banner.startAt)
  return Number.isFinite(time) && time > Date.now()
}

const monthFormat = new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' })

/** "2026.11" (games without patch numbers) -> "Nov 2026"; "3.4" -> "Patch 3.4". */
export function versionLabel(version: string) {
  const month = /^(\d{4})\.(\d{2})$/.exec(version)
  if (month) return monthFormat.format(Date.UTC(Number(month[1]), Number(month[2]) - 1, 1))
  return version === 'All versions' ? version : `Patch ${version}`
}


export function coverFor(presetId: string): string {
  const game = presetToGame[presetId]
  return game ? (gameCovers as Record<string, string>)[game] ?? '' : ''
}

/**
 * Maps a small character icon to full-size art when the host has it.
 * Returns '' when no larger art is known (the icon is used instead).
 */
export function splashUrl(iconUrl: string): string {
  const rules: [RegExp, string][] = [
    [/^https:\/\/enka\.network\/ui\/UI_AvatarIcon_(\w+)\.png$/, 'https://enka.network/ui/UI_Gacha_AvatarImg_$1.png'],
    [/^(https:\/\/cdn\.jsdelivr\.net\/gh\/Mar-7th\/StarRailRes@master)\/icon\/character\/(\d+)\.png$/, '$1/image/character_preview/$2.png'],
    [/^(https:\/\/www\.starrailbuilds\.com\/hsr-assets\/SpriteOutput\/AvatarRoundIcon\/Avatar)\/(\d+)\.png$/, 'https://cdn.jsdelivr.net/gh/Mar-7th/StarRailRes@master/image/character_preview/$2.png'],
    [/^https:\/\/enka\.network\/ui\/zzz\/IconRoleCircle(\d+)\.png$/, 'https://enka.network/ui/zzz/IconRole$1.png'],
    [/^https:\/\/assets\.bannerhistory\.app\/icons\/arknights\/operators\/(char_[\w]+)\.webp$/, 'https://raw.githubusercontent.com/yuanyan3060/ArknightsGameResource/main/skin/$1_1b.png'],
  ]
  for (const [pattern, replacement] of rules) {
    if (pattern.test(iconUrl)) return iconUrl.replace(pattern, replacement)
  }
  return ''
}
