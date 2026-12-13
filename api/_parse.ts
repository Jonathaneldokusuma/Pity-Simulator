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
  /** Rate-up 4-stars of this banner, when a source publishes them */
  fourStars?: string[]
  /** Full-size character art (portrait), when known */
  portrait?: string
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
  nikke: 'nikke-pickup-history',
  ba: 'ba-pickup-history',
  gf2: 'gf2-pickup-history',
  p5x: 'p5x-pickup-history',
  czn: 'czn-pickup-history',
  nte: 'nte-pickup-history',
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

const patchGames = new Set(['genshin', 'hsr', 'zzz', 'wuwa'])

export type HistoryResult = { art: Record<string, string>; extra: LiveBanner[]; dateArt: Record<string, string> }

export function parseHistory(html: string, game: string): HistoryResult {
  const art: Record<string, string> = {}
  const dateArt: Record<string, string> = {}
  const extra: LiveBanner[] = []
  for (const record of extractObjects(decodePayload(html))) {
    // Some games (NIKKE...) only reference characters indirectly: key their art by start date.
    const artImages = Array.isArray(record.artImages)
      ? (record.artImages as unknown[]).filter((url): url is string => typeof url === 'string' && /^https:\/\//.test(url))
      : []
    const recordStart = toIso(record.startAt ?? record.start)
    if (artImages.length > 0 && recordStart && !dateArt[recordStart.slice(0, 10)]) dateArt[recordStart.slice(0, 10)] = artImages[0]

    const characters = Array.isArray(record.characters) ? (record.characters as Unit[]) : []
    const weapons = Array.isArray(record.weapons) ? (record.weapons as Unit[]) : []
    if (typeof record.kind !== 'string' && characters.length === 0) continue
    if (!('startAt' in record) && !('start' in record)) continue
    const idMatch = /(\d+\.\d+)[-_]P?(\d+)/i.exec(String(record.id))
    const startAt = toIso(record.startAt ?? record.start)
    // Games without patch numbers use year.month, like the rerun pages.
    const version = String(record.version ?? (patchGames.has(game) ? idMatch?.[1] : undefined) ?? (startAt ? startAt.slice(0, 7).replace('-', '.') : ''))
    if (!version) continue
    const phase = Number(record.phase ?? idMatch?.[2] ?? 0)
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
  return { art, extra, dateArt }
}

const BROWSER_HEADERS = {
  'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
  accept: 'text/html,application/xhtml+xml',
  'accept-language': 'en-US,en;q=0.9',
}

/* ---------- paimon-moe: per-banner rate-up 4-stars for Genshin ---------- */

const PAIMON_URL = 'https://raw.githubusercontent.com/MadeBaruna/paimon-moe/main/src/data/banners.js'

type PaimonEntry = { section: string; version: string; featured: string[]; rare: string[] }

const smallWords = new Set(['of', 'the', 'and', 'to', 'in', 'from'])
const idToName = (id: string) => id.split('_')
  .map((part, index) => index > 0 && smallWords.has(part) ? part : part.charAt(0).toUpperCase() + part.slice(1))
  .join(' ')

export function parsePaimon(js: string): PaimonEntry[] {
  // Commented-out entries are the second banner of a dual phase: keep them.
  const text = js.replace(/^\s*\/\/ ?/gm, '')
  const entries: PaimonEntry[] = []
  const sectionStarts = [...text.matchAll(/^ {2}(beginners|standard|characters|weapons|chronicled): \[/gm)].map((match) => ({ name: match[1], index: match.index ?? 0 }))
  for (const block of text.matchAll(/\{[^{}]*featured:\s*\[([^\]]*)\][^{}]*featuredRare:\s*\[([^\]]*)\][^{}]*\}/g)) {
    const index = block.index ?? 0
    const section = [...sectionStarts].reverse().find((start) => start.index < index)?.name ?? ''
    const version = /version:\s*'([^']+)'/.exec(block[0])?.[1] ?? ''
    const list = (raw: string) => [...raw.matchAll(/'([^']+)'/g)].map((match) => idToName(match[1]))
    if (version) entries.push({ section, version, featured: list(block[1]), rare: list(block[2]) })
  }
  return entries
}

const sameUnit = (a: string, b: string) => {
  const x = norm(a), y = norm(b)
  return x === y || x.startsWith(y) || y.startsWith(x) || x.endsWith(y) || y.endsWith(x)
}

function attachPaimon(banners: LiveBanner[], entries: PaimonEntry[]) {
  for (const banner of banners) {
    const section = banner.category === 'weapon' ? 'weapons' : banner.category === 'chronicled' ? 'chronicled' : 'characters'
    const names = banner.featured ?? [banner.name]
    const match = entries.find((entry) => entry.section === section && entry.version === banner.version
      && names.some((name) => entry.featured.some((unit) => sameUnit(unit, name))))
    if (match && match.rare.length > 0) banner.fourStars = match.rare
  }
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
        const { art, extra, dateArt } = parseHistory(await history.text(), game)
        const perDay = new Map<string, number>()
        for (const banner of banners) perDay.set(banner.startAt.slice(0, 10), (perDay.get(banner.startAt.slice(0, 10)) ?? 0) + 1)
        for (const banner of banners) {
          const url = art[`${banner.version}|${norm(banner.name)}`]
            // Date match only when exactly one banner starts that day, so art never lands on the wrong unit.
            ?? (perDay.get(banner.startAt.slice(0, 10)) === 1 ? dateArt[banner.startAt.slice(0, 10)] : undefined)
          if (url) banner.art = url
        }
        banners.push(...extra)
      }
    } catch { /* history is optional */ }
  }
  try {
    await attachPortraits(game, banners)
  } catch { /* portraits are optional */ }
  if (game === 'hsr') {
    try {
      await attachHsr(banners)
    } catch { /* HSR extras are optional */ }
  }
  if (game === 'genshin') {
    try {
      const paimon = await fetch(PAIMON_URL)
      if (paimon.ok) attachPaimon(banners, parsePaimon(await paimon.text()))
    } catch { /* 4-star data is optional */ }
  }
  return banners.sort((a, b) => b.startAt.localeCompare(a.startAt) || a.name.localeCompare(b.name))
}

/* ---------- full-size portraits from per-game databases ---------- */

async function attachPortraits(game: string, banners: LiveBanner[]) {
  if (game === 'ba') {
    // SchaleDB: icon file name == student PathName.
    const response = await fetch('https://schaledb.com/data/en/students.min.json')
    if (!response.ok) return
    const data = (await response.json()) as Record<string, { Id: number; PathName: string }> | { Id: number; PathName: string }[]
    const ids = new Map((Array.isArray(data) ? data : Object.values(data)).map((student) => [student.PathName, student.Id]))
    for (const banner of banners) {
      const path = /\/students\/([^/.]+)\./.exec(banner.imageUrl)?.[1]
      const id = path ? ids.get(path) : undefined
      if (id) banner.portrait = `https://schaledb.com/images/student/portrait/${id}.webp`
    }
  }
  if (game === 'fgo') {
    // Atlas Academy: icon file name == servant collectionNo.
    const response = await fetch('https://api.atlasacademy.io/export/NA/basic_servant.json')
    if (!response.ok) return
    const data = (await response.json()) as { id: number; collectionNo: number }[]
    const ids = new Map(data.map((servant) => [servant.collectionNo, servant.id]))
    for (const banner of banners) {
      const number = Number(/\/icons\/fgo\/(\d+)\./.exec(banner.imageUrl)?.[1])
      const id = ids.get(number)
      if (id) banner.portrait = `https://static.atlasacademy.io/NA/CharaGraph/${id}/${id}a@1.png`
    }
  }
}

/* ---------- Fandom wiki: official banner images named "{banner} {YYYY-MM-DD}" ---------- */

const WIKI_HEADERS = { 'user-agent': 'pity-simulator (fan-made gacha simulator)' }

/** Resolves wiki file base names (no extension) to image URLs, 25 names per request. */
export async function resolveWikiFiles(host: string, names: string[]): Promise<Map<string, string>> {
  const found = new Map<string, string>()
  const unique = [...new Set(names)]
  for (let index = 0; index < unique.length; index += 25) {
    const chunk = unique.slice(index, index + 25)
    const titles = chunk.flatMap((name) => [`File:${name}.png`, `File:${name}.jpg`])
    const url = `https://${host}/api.php?action=query&prop=imageinfo&iiprop=url&format=json&titles=${encodeURIComponent(titles.join('|'))}`
    try {
      const response = await fetch(url, { headers: WIKI_HEADERS })
      if (!response.ok) continue
      const data = (await response.json()) as { query?: { pages?: Record<string, { title: string; imageinfo?: { url: string }[] }> } }
      for (const page of Object.values(data.query?.pages ?? {})) {
        const imageUrl = page.imageinfo?.[0]?.url
        if (!imageUrl) continue
        const base = page.title.replace(/^File:/, '').replace(/\.(png|jpe?g)$/i, '')
        const key = chunk.find((name) => name.replace(/_/g, ' ').toLowerCase() === base.toLowerCase())
        if (key && !found.has(key)) found.set(key, imageUrl)
      }
    } catch { /* skip this chunk */ }
  }
  return found
}

/* ---------- Honkai: Star Rail: real rate-up 4-stars, light cone banners, wiki art ---------- */

type HsrWarp = { desc: string; gacha_type: string; id: string; version: string; rateup: number; rateup4: number[]; start_time: number }
type HsrIndex = Record<string, { id: string; name: string }>

const SR_RES = 'https://cdn.jsdelivr.net/gh/Mar-7th/StarRailRes@master'

async function attachHsr(banners: LiveBanner[]) {
  const [warpsResponse, charsResponse, conesResponse] = await Promise.all([
    fetch('https://raw.githubusercontent.com/sorrainee/hsr-warp-banner-history/main/index.json'),
    fetch('https://raw.githubusercontent.com/Mar-7th/StarRailRes/master/index_min/en/characters.json'),
    fetch('https://raw.githubusercontent.com/Mar-7th/StarRailRes/master/index_min/en/light_cones.json'),
  ])
  if (!warpsResponse.ok || !charsResponse.ok || !conesResponse.ok) return
  const warps = ((await warpsResponse.json()) as { banners: HsrWarp[] }).banners
  const chars = (await charsResponse.json()) as HsrIndex
  const cones = (await conesResponse.json()) as HsrIndex
  const nameOf = (id: number) => chars[String(id)]?.name ?? cones[String(id)]?.name ?? ''
  // Wiki file dates can differ from the server start by a day or two: try nearby dates.
  const wikiName = new Map<LiveBanner, string[]>()
  const nearDates = (seconds: number) => [0, 1, -1, 2, -2].map((days) =>
    new Date((seconds + 8 * 3600 + days * 86400) * 1000).toISOString().slice(0, 10))
  const coneBanners: LiveBanner[] = []

  for (const warp of warps) {
    if (!warp.start_time || !warp.rateup) continue
    // Banner dates on the wiki follow server time (UTC+8).
    const fiveName = nameOf(warp.rateup)
    const fourNames = warp.rateup4.map(nameOf).filter(Boolean)
    if (!fiveName) continue
    if (warp.gacha_type === '11') {
      const banner = banners.find((item) => !item.category && item.version === warp.version && sameUnit(item.name, fiveName))
      if (!banner) continue
      if (fourNames.length > 0) banner.fourStars = fourNames
      wikiName.set(banner, nearDates(warp.start_time).map((day) => `${warp.desc} ${day}`))
    } else if (warp.gacha_type === '12') {
      const banner: LiveBanner = {
        id: `hsr-lightcone-${warp.id}`, name: fiveName, version: warp.version, phase: 0,
        startAt: new Date(warp.start_time * 1000).toISOString().slice(0, 16).replace('T', ' ') + ' UTC',
        imageUrl: `${SR_RES}/icon/light_cone/${warp.rateup}.png`, rank: 5, kind: 'weapon', collab: false,
        category: 'weapon', featured: [fiveName], fourStars: fourNames,
        portrait: `${SR_RES}/image/light_cone_portrait/${warp.rateup}.png`,
      }
      coneBanners.push(banner)
      wikiName.set(banner, nearDates(warp.start_time).map((day) => `${warp.desc} ${day}`))
    }
  }

  // Phase = order of start dates within a version.
  for (const banner of coneBanners) {
    const starts = [...new Set(coneBanners.filter((item) => item.version === banner.version).map((item) => item.startAt))].sort()
    banner.phase = starts.indexOf(banner.startAt) + 1
  }
  banners.push(...coneBanners)

  const missing = [...wikiName.entries()].filter(([banner]) => !banner.art)
  const files = await resolveWikiFiles('honkai-star-rail.fandom.com', missing.flatMap(([, names]) => names))
  for (const [banner, names] of missing) {
    const url = names.map((name) => files.get(name)).find(Boolean)
    if (url) banner.art = url
  }
}
