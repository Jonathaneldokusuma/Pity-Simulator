// Parses bannerhistory.app pages (Next.js RSC payload) into banner records.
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
  /** Which banner list it belongs to: character (default), limited, weapon, chronicled */
  category?: string
  /** All rate-up units when there are several (chronicled pools, weapon pairs) */
  featured?: string[]
  /** Official banner artwork, when the source has it */
  art?: string
}

export const SLUGS: Record<string, string> = {
  genshin: 'genshin-banners',
  hsr: 'hsr-banners',
  zzz: 'zzz-banners',
  wuwa: 'wuwa-banners',
  arknights: 'arknights-banners',
  endfield: 'endfield-banners',
  nte: 'nte-banners',
  ba: 'ba-banners',
  nikke: 'nikke-banners',
  fgo: 'fgo-banners',
  gf2: 'gf2-banners',
  p5x: 'p5x-banners',
  czn: 'czn-banners',
}

function decodePayload(html: string) {
  const chunks: string[] = []
  const re = /self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)/g
  let match: RegExpExecArray | null
  while ((match = re.exec(html))) {
    try { chunks.push(JSON.parse(`"${match[1]}"`)) } catch { /* skip malformed chunk */ }
  }
  return chunks.join('')
}

// Pull every balanced {...} record object (starting {"key": or {"id":) out of the payload.
function extractObjects(text: string) {
  const out: Record<string, unknown>[] = []
  let from = 0
  for (;;) {
    const a = text.indexOf('{"key":', from)
    const b = text.indexOf('{"id":', from)
    const start = a < 0 ? b : b < 0 ? a : Math.min(a, b)
    if (start < 0) break
    let depth = 0, inStr = false, end = -1
    for (let i = start; i < text.length; i++) {
      const c = text[i]
      if (inStr) { if (c === '\\') i++; else if (c === '"') inStr = false; continue }
      if (c === '"') inStr = true
      else if (c === '{') depth++
      else if (c === '}' && --depth === 0) { end = i; break }
    }
    if (end < 0) break
    try { out.push(JSON.parse(text.slice(start, end + 1))) } catch { /* ignore */ }
    from = start + 6
  }
  return out
}

function toIso(value: unknown) {
  if (typeof value === 'number') return new Date(value).toISOString().slice(0, 16).replace('T', ' ') + ' UTC'
  return typeof value === 'string' ? value : ''
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

export function parseBanners(html: string, game: string): LiveBanner[] {
  const seen = new Set<string>()
  const banners: LiveBanner[] = []
  for (const obj of extractObjects(decodePayload(html))) {
    const pickups = obj.pickups
    const rank = Number(obj.rank)
    const nameField = obj.enName ?? (typeof obj.name === 'object' ? (obj.name as Record<string, string> | null)?.en : obj.name)
    const name = typeof nameField === 'string' ? nameField : String(obj.key ?? '')
    if (!Array.isArray(pickups) || !name || (Number.isFinite(rank) && rank < 5)) continue
    const kind: LiveBanner['kind'] = 'character'
    const icon = typeof obj.icon === 'string' ? obj.icon : ''
    for (const p of pickups as Record<string, unknown>[]) {
      const startAt = toIso(p.startAt ?? p.startMs ?? p.start)
      // Games without patch numbers are grouped by year.month of the banner start.
      const version = String(p.version ?? (startAt ? startAt.slice(0, 7).replace('-', '.') : ''))
      if (!version) continue
      const order = Number(p.order ?? p.period ?? 0)
      const pickupKind = typeof p.kind === 'string' ? p.kind : ''
      const id = `${game}-${kind}-${version}-${slug(name)}-${order}`
      if (seen.has(id)) continue
      seen.add(id)
      banners.push({
        id, name, version,
        phase: Number(p.phase ?? 0),
        startAt,
        imageUrl: icon.startsWith('/') ? `https://bannerhistory.app${icon}` : icon,
        rank: Number.isFinite(rank) ? rank : 5, kind,
        collab: (typeof p.collab === 'string' && p.collab !== '$undefined') || pickupKind === 'collab',
        ...(pickupKind === 'limited' ? { category: 'limited' } : {}),
      })
    }
  }
  // Derive phase from start date order within a version.
  const byVersion = new Map<string, string[]>()
  for (const b of banners) {
    const dates = byVersion.get(`${b.kind}|${b.version}`) ?? []
    if (!dates.includes(b.startAt)) dates.push(b.startAt)
    byVersion.set(`${b.kind}|${b.version}`, dates)
  }
  for (const b of banners) {
    if (b.phase) continue
    const dates = [...(byVersion.get(`${b.kind}|${b.version}`) ?? [])].sort()
    b.phase = Math.max(1, dates.indexOf(b.startAt) + 1)
  }
  return banners.sort((a, b) => b.startAt.localeCompare(a.startAt) || a.name.localeCompare(b.name))
}


/* ---------- pickup-history pages: banner art, chronicled + weapon banners ---------- */

export const HISTORY_SLUGS: Record<string, string> = {
  genshin: 'genshin-pickup-history',
  hsr: 'hsr-pickup-history',
  zzz: 'zzz-pickup-history',
  wuwa: 'wuwa-pickup-history',
}

type Unit = { id?: string; enName?: string; name?: unknown; icon?: string }

const unitName = (unit: Unit) => {
  const name = unit.enName ?? (typeof unit.name === 'object' ? (unit.name as Record<string, string> | null)?.en : unit.name)
  return typeof name === 'string' ? name : String(unit.id ?? '')
}

const norm = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '')

// Collect {character, url} pairs from any art object shape.
function collectArt(node: unknown, out: { character?: string; url: string }[], character?: string) {
  if (!node || typeof node !== 'object') return
  if (Array.isArray(node)) { node.forEach((item) => collectArt(item, out, character)); return }
  const record = node as Record<string, unknown>
  const tag = typeof record.character === 'string' ? record.character : character
  const src = record.src
  const url = typeof src === 'string' ? src : src && typeof src === 'object' ? (src as Record<string, string>).en : undefined
  if (typeof url === 'string' && /^https:\/\/.+\.(png|jpe?g|webp)$/i.test(url)) out.push({ character: tag, url })
  for (const [key, value] of Object.entries(record)) {
    if (key !== 'src' && key !== 'links' && key !== 'notes') collectArt(value, out, tag)
  }
}

export type HistoryResult = { art: Record<string, string>; extra: LiveBanner[] }

export function parseHistory(html: string, game: string): HistoryResult {
  const art: Record<string, string> = {}
  const extra: LiveBanner[] = []
  for (const record of extractObjects(decodePayload(html))) {
    const characters = Array.isArray(record.characters) ? (record.characters as Unit[]) : []
    const weapons = Array.isArray(record.weapons) ? (record.weapons as Unit[]) : []
    if (typeof record.kind !== 'string' && characters.length === 0) continue
    if (!('startAt' in record) && !('start' in record)) continue
    const idMatch = /(\d+\.\d+)[-_]P?(\d+)/i.exec(String(record.id))
    const version = String(record.version ?? idMatch?.[1] ?? '')
    if (!version) continue
    const phase = Number(record.phase ?? idMatch?.[2] ?? 0)
    const startAt = toIso(record.startAt ?? record.start)
    const kind = String(record.kind ?? 'character')

    // Official art -> keyed by version|character so character banners can use it.
    const pieces: { character?: string; url: string }[] = []
    collectArt(record.art, pieces)
    pieces.forEach((piece, index) => {
      const unit = piece.character
        ? characters.find((item) => item.id === piece.character || norm(unitName(item)) === norm(piece.character ?? ''))
        : characters[index] ?? characters[0]
      const name = unit ? unitName(unit) : piece.character
      if (name && !art[`${version}|${norm(name)}`]) art[`${version}|${norm(name)}`] = piece.url
    })

    if (kind === 'chronicled' && characters.length > 0) {
      const names = [...characters, ...weapons].map(unitName)
      extra.push({
        id: `${game}-chronicled-${version}`, name: String(record.title ?? 'Chronicled Wish').replace(/^Chronicled Wish · /, ''),
        version, phase: 1, startAt, imageUrl: characters[0].icon ?? '', rank: 5, kind: 'character', collab: false,
        category: 'chronicled', featured: names, art: pieces[0]?.url,
      })
    }
    if (kind === 'character' && weapons.length > 0) {
      extra.push({
        id: `${game}-weapon-${version}-p${phase}`, name: unitName(weapons[0]),
        version, phase, startAt, imageUrl: weapons[0].icon ?? '', rank: 5, kind: 'weapon', collab: false,
        category: 'weapon', featured: weapons.map(unitName),
      })
    }
  }
  return { art, extra }
}

const BROWSER_HEADERS = {
  'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
  accept: 'text/html,application/xhtml+xml',
  'accept-language': 'en-US,en;q=0.9',
}

/** Fetches and combines every bannerhistory page for one game. */
export async function fetchGameBanners(game: string): Promise<LiveBanner[]> {
  const slug = SLUGS[game]
  if (!slug) throw new Error(`unknown game ${game}`)
  const response = await fetch(`https://bannerhistory.app/en/${slug}`, { headers: BROWSER_HEADERS })
  if (!response.ok) throw new Error(`upstream ${response.status}`)
  const banners = parseBanners(await response.text(), game)
  if (banners.length === 0) throw new Error('no banners parsed')
  const historySlug = HISTORY_SLUGS[game]
  if (historySlug) {
    try {
      const history = await fetch(`https://bannerhistory.app/en/${historySlug}`, { headers: BROWSER_HEADERS })
      if (history.ok) {
        const { art, extra } = parseHistory(await history.text(), game)
        for (const banner of banners) {
          const url = art[`${banner.version}|${norm(banner.name)}`]
          if (url) banner.art = url
        }
        banners.push(...extra)
      }
    } catch { /* history is optional */ }
  }
  return banners.sort((a, b) => b.startAt.localeCompare(a.startAt) || a.name.localeCompare(b.name))
}
