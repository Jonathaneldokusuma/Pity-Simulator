export type LiveBanner = {
  id: string
  name: string
  version: string
  phase: number
  startAt: string
  imageUrl: string
  collab: boolean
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

export async function loadSnapshot(game: LiveGame): Promise<LiveBanner[]> {
  const load = snapshotModules[`./data/snapshots/${game}.json`]
  return load ? load() : []
}

/** Fetches fresh banner history from the /api/banners serverless proxy. */
export async function fetchLiveBanners(game: LiveGame, signal?: AbortSignal): Promise<LiveBanner[]> {
  const response = await fetch(`/api/banners?game=${game}`, { signal })
  if (!response.ok) throw new Error(`banners ${game}: ${response.status}`)
  const payload = (await response.json()) as { banners?: LiveBanner[] }
  if (!Array.isArray(payload.banners) || payload.banners.length === 0) throw new Error('empty payload')
  return payload.banners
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
