import snapshot from './data/bannerSnapshot.json'

export type LiveBanner = {
  id: string
  name: string
  version: string
  phase: number
  startAt: string
  imageUrl: string
  rank: number
  kind: 'character' | 'weapon'
  collab: boolean
}

export type LiveGame = 'genshin' | 'hsr' | 'zzz' | 'wuwa'

export const presetToGame: Record<string, LiveGame> = {
  'genshin-character': 'genshin',
  'star-rail-character': 'hsr',
  'zenless-signal': 'zzz',
  'wuwa-convene': 'wuwa',
}

const snapshotData = snapshot as unknown as Record<LiveGame, LiveBanner[]> & { updatedAt: string }

export const snapshotUpdatedAt = snapshotData.updatedAt

export function snapshotBanners(game: LiveGame): LiveBanner[] {
  return snapshotData[game] ?? []
}

/** Fetches fresh banner history from the /api/banners serverless proxy. */
export async function fetchLiveBanners(game: LiveGame, signal?: AbortSignal): Promise<LiveBanner[]> {
  const response = await fetch(`/api/banners?game=${game}`, { signal })
  if (!response.ok) throw new Error(`banners ${game}: ${response.status}`)
  const payload = (await response.json()) as { banners?: LiveBanner[] }
  if (!Array.isArray(payload.banners) || payload.banners.length === 0) throw new Error('empty payload')
  return payload.banners
}

export function isUpcoming(banner: { startAt?: string }) {
  if (!banner.startAt) return false
  const time = Date.parse(banner.startAt.replace(' CST', '+08:00').replace(' ', 'T'))
  return Number.isFinite(time) && time > Date.now()
}
