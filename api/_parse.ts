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
      const id = `${game}-${kind}-${version}-${slug(name)}-${order}`
      if (seen.has(id)) continue
      seen.add(id)
      banners.push({
        id, name, version,
        phase: Number(p.phase ?? 0),
        startAt,
        imageUrl: icon.startsWith('/') ? `https://bannerhistory.app${icon}` : icon,
        rank: Number.isFinite(rank) ? rank : 5, kind,
        collab: typeof p.collab === 'string' && p.collab !== '$undefined',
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
