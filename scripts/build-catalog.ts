/**
 * Builds src/data/catalog/{game}.json: units, weapons and gear sets with icons,
 * used by the build and team pickers. Run: npm run catalog
 *
 * Sources: Project Amber (Genshin), StarRailRes (Star Rail), Enka (ZZZ),
 * Encore (Wuthering Waves); other games use the banner snapshots.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'

/** n: name, i: picture, r: rarity, d: set bonuses as [pieces, effect]. */
type Entry = { n: string; i: string; r?: number; d?: [string, string][] }
/** extras: a game-specific fourth list (Endfield weapon essences). */
type Catalog = { units: Entry[]; weapons: Entry[]; sets: Entry[]; extras?: Entry[] }

const OUT = 'src/data/catalog'
const UA = { 'user-agent': 'gacha-hub catalog builder (fan site)' }

async function get<T>(url: string): Promise<T> {
  const response = await fetch(url, { headers: UA })
  if (!response.ok) throw new Error(`${url}: ${response.status}`)
  return response.json() as Promise<T>
}

/** Removes game markup like <color=...> and {0} placeholders left in effect text. */
const clean = (text: string) => text.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()

/** Two effects: 2-piece and 4-piece. One effect: `single` (Genshin circlets are 1-piece, Star Rail planars 2-piece). */
function bonuses(effects: string[], single = '2-piece'): [string, string][] {
  const list = effects.map(clean).filter(Boolean)
  const labels = list.length === 1 ? [single] : ['2-piece', '4-piece']
  return list.slice(0, 2).map((effect, index) => [labels[index], effect])
}

const byName = (list: Entry[]) => {
  const seen = new Map<string, Entry>()
  for (const entry of list) if (entry.n && !seen.has(entry.n.toLowerCase())) seen.set(entry.n.toLowerCase(), entry)
  return [...seen.values()].sort((a, b) => (b.r ?? 0) - (a.r ?? 0) || a.n.localeCompare(b.n))
}

async function genshin(): Promise<Catalog> {
  const base = 'https://gi.yatta.moe/api/v2/en'
  const ui = (icon: string) => `https://gi.yatta.moe/assets/UI/${icon}.png`
  type Items<T> = { data: { items: Record<string, T> } }
  const [avatars, weapons, relics] = await Promise.all([
    get<Items<{ name: string; icon: string; rank: number; id: string | number }>>(`${base}/avatar`),
    get<Items<{ name: string; icon: string; rank: number }>>(`${base}/weapon`),
    get<Items<{ name: string; icon: string; levelList: number[]; affixList?: Record<string, string> }>>(`${base}/reliquary`),
  ])
  return {
    units: byName(Object.values(avatars.data.items)
      .filter((avatar) => !String(avatar.id).startsWith('10000005') && !String(avatar.id).startsWith('10000007'))
      .map((avatar) => ({ n: avatar.name, i: ui(avatar.icon), r: avatar.rank }))
      .concat([{ n: 'Traveler', i: ui('UI_AvatarIcon_PlayerGirl'), r: 5 }])),
    weapons: byName(Object.values(weapons.data.items).filter((weapon) => weapon.rank >= 3).map((weapon) => ({ n: weapon.name, i: ui(weapon.icon), r: weapon.rank }))),
    sets: byName(Object.values(relics.data.items).filter((set) => Math.max(...set.levelList) >= 4).map((set) => ({ n: set.name, i: ui(`reliquary/${set.icon}`), r: Math.max(...set.levelList), d: bonuses(Object.values(set.affixList ?? {}), '1-piece') }))),
  }
}

const PATHS: Record<string, string> = {
  Warrior: 'Destruction', Rogue: 'The Hunt', Mage: 'Erudition', Shaman: 'Harmony', Warlock: 'Nihility',
  Knight: 'Preservation', Priest: 'Abundance', Memory: 'Remembrance', Elation: 'Elation',
}

async function hsr(): Promise<Catalog> {
  const base = 'https://cdn.jsdelivr.net/gh/Mar-7th/StarRailRes@master'
  const [characters, cones, relics] = await Promise.all([
    get<Record<string, { id: string; name: string; rarity: number; path: string }>>(`${base}/index_min/en/characters.json`),
    get<Record<string, { id: string; name: string; rarity: number }>>(`${base}/index_min/en/light_cones.json`),
    get<Record<string, { id: string; name: string; desc?: string[] }>>(`${base}/index_min/en/relic_sets.json`),
  ])
  const units = Object.values(characters).map((character) => {
    // The Trailblazer appears once per path; name each one.
    const name = character.name === '{NICKNAME}' ? `Trailblazer (${PATHS[character.path] ?? character.path})` : character.name
    return { n: name, i: `${base}/icon/character/${character.id}.png`, r: character.rarity }
  })
  return {
    units: byName(units),
    weapons: byName(Object.values(cones).filter((cone) => cone.rarity >= 3).map((cone) => ({ n: cone.name, i: `${base}/icon/light_cone/${cone.id}.png`, r: cone.rarity }))),
    sets: byName(Object.values(relics).map((set) => ({ n: set.name, i: `${base}/icon/relic/${set.id}.png`, d: bonuses(set.desc ?? []) }))),
  }
}

async function zzz(): Promise<Catalog> {
  const base = 'https://raw.githubusercontent.com/EnkaNetwork/API-docs/master/store/zzz'
  const [avatars, weapons, equipment, locs] = await Promise.all([
    get<Record<string, { Name: string; Rarity: number; CircleIcon: string }>>(`${base}/avatars.json`),
    get<Record<string, { ItemName: string; Rarity: number; ImagePath: string }>>(`${base}/weapons.json`),
    get<{ Suits: Record<string, { Icon: string; Name: string }> }>(`${base}/equipments.json`),
    get<{ en: Record<string, string> }>(`${base}/locs.json`),
  ])
  const name = (key: string) => locs.en[key] ?? ''
  const img = (path: string) => `https://enka.network${path}`
  return {
    units: byName(Object.values(avatars).map((avatar) => ({ n: name(avatar.Name), i: img(avatar.CircleIcon), r: avatar.Rarity === 4 ? 5 : 4 }))),
    weapons: byName(Object.values(weapons).filter((weapon) => weapon.Rarity >= 3).map((weapon) => ({ n: name(weapon.ItemName), i: img(weapon.ImagePath), r: weapon.Rarity + 1 }))),
    sets: byName(Object.values(equipment.Suits).map((suit) => ({ n: name(suit.Name), i: img(suit.Icon) }))),
  }
}

async function wuwa(): Promise<Catalog> {
  const base = 'https://api-v2.encore.moe/api/en'
  const [roles, weapons, echoes] = await Promise.all([
    get<{ roleList: { Name: string; QualityId: number; RoleHeadIcon: string }[] }>(`${base}/character`),
    get<{ weapons: { Name: string; QualityId: number; Icon: string }[] }>(`${base}/weapon`),
    get<{ Echo: { FetterGroups?: { Name: string; Icon: string; Fetters?: { Key: number; EffectDescription: string }[] }[] }[] }>(`${base}/echo`),
  ])
  const sets: Entry[] = []
  for (const echo of echoes.Echo) {
    for (const group of echo.FetterGroups ?? []) {
      const fetters = [...(group.Fetters ?? [])].sort((a, b) => a.Key - b.Key)
      sets.push({ n: group.Name, i: group.Icon, d: fetters.map((fetter) => [`${fetter.Key}-piece`, clean(fetter.EffectDescription)]) })
    }
  }
  return {
    units: byName(roles.roleList.map((role) => ({ n: role.Name, i: role.RoleHeadIcon, r: role.QualityId }))),
    weapons: byName(weapons.weapons.filter((weapon) => weapon.QualityId >= 3).map((weapon) => ({ n: weapon.Name, i: weapon.Icon, r: weapon.QualityId }))),
    sets: byName(sets),
  }
}

async function arknights(): Promise<Catalog> {
  const table = await get<Record<string, { name: string; rarity: string; profession: string; isNotObtainable: boolean }>>(
    'https://raw.githubusercontent.com/Kengxxiao/ArknightsGameData_YoStar/main/en_US/gamedata/excel/character_table.json')
  const classes = new Set(['PIONEER', 'WARRIOR', 'TANK', 'SNIPER', 'CASTER', 'MEDIC', 'SUPPORT', 'SPECIAL'])
  return {
    units: byName(Object.entries(table)
      .filter(([id, op]) => id.startsWith('char_') && !op.isNotObtainable && classes.has(op.profession))
      .map(([id, op]) => ({ n: op.name, i: `https://raw.githubusercontent.com/yuanyan3060/ArknightsGameResource/main/avatar/${id}.png`, r: Number(op.rarity.replace('TIER_', '')) }))),
    weapons: [],
    sets: [],
  }
}

async function ba(): Promise<Catalog> {
  const students = await get<Record<string, { Id: number; Name: string; StarGrade: number }>>('https://schaledb.com/data/en/students.min.json')
  return {
    units: byName(Object.values(students).map((student) => ({ n: student.Name, i: `https://schaledb.com/images/student/icon/${student.Id}.webp`, r: student.StarGrade + 2 }))),
    weapons: [],
    sets: [],
  }
}

async function fgo(): Promise<Catalog> {
  type Card = { name: string; collectionNo: number; type: string; rarity: number; face: string; flag: string }
  const [servants, essences] = await Promise.all([
    get<Card[]>('https://api.atlasacademy.io/export/NA/basic_servant.json'),
    get<Card[]>('https://api.atlasacademy.io/export/NA/basic_equip.json'),
  ])
  return {
    units: byName(servants.filter((servant) => servant.collectionNo > 0 && ['normal', 'heroine'].includes(servant.type)).map((servant) => ({ n: servant.name, i: servant.face, r: servant.rarity }))),
    weapons: byName(essences.filter((essence) => essence.collectionNo > 0 && essence.rarity >= 4 && !/FriendShip|Campaign/i.test(essence.flag)).map((essence) => ({ n: essence.name, i: essence.face, r: essence.rarity }))),
    sets: [],
  }
}

/* ---------- community wikis (MediaWiki API) ---------- */

type WikiPage = { title: string; thumbnail?: { source: string }; imageinfo?: { thumburl?: string; url: string }[] }

async function wikiQuery(host: string, params: Record<string, string>): Promise<WikiPage[]> {
  const pages: WikiPage[] = []
  let cont: Record<string, string> = {}
  for (let round = 0; round < 10; round += 1) {
    const query = new URLSearchParams({ action: 'query', format: 'json', ...params, ...cont })
    const data = await get<{ query?: { pages?: Record<string, WikiPage> }; continue?: Record<string, string> }>(`https://${host}/api.php?${query}`)
    pages.push(...Object.values(data.query?.pages ?? {}))
    if (!data.continue) break
    cont = data.continue
  }
  return pages
}

/** Pages in a category, each with its main picture. */
async function wikiPages(host: string, category: string): Promise<Entry[]> {
  const pages = await wikiQuery(host, {
    generator: 'categorymembers', gcmtitle: `Category:${category}`, gcmlimit: '500', gcmnamespace: '0',
    prop: 'pageimages', piprop: 'thumbnail', pithumbsize: '160',
  })
  return pages.filter((page) => page.thumbnail).map((page) => ({ n: page.title, i: page.thumbnail!.source }))
}

/** Picture files in a category, named "<Name> icon.png". */
async function wikiFiles(host: string, category: string): Promise<Entry[]> {
  const pages = await wikiQuery(host, {
    generator: 'categorymembers', gcmtitle: `Category:${category}`, gcmlimit: '500', gcmtype: 'file',
    prop: 'imageinfo', iiprop: 'url', iiurlwidth: '160',
  })
  return pages.flatMap((page) => {
    const info = page.imageinfo?.[0]
    const name = page.title.replace(/^File:/, '').replace(/\.\w+$/, '').replace(/ icon$/i, '').trim()
    return info ? [{ n: name, i: info.thumburl ?? info.url }] : []
  })
}

async function wikiNames(host: string, category: string, suffix: RegExp): Promise<Entry[]> {
  const query = new URLSearchParams({ action: 'query', format: 'json', list: 'categorymembers', cmtitle: `Category:${category}`, cmtype: 'page|subcat', cmlimit: '500' })
  const data = await get<{ query: { categorymembers: { title: string }[] } }>(`https://${host}/api.php?${query}`)
  return data.query.categorymembers.map((member) => ({ n: member.title.replace(/^Category:/, '').replace(suffix, '').trim(), i: '' }))
}

async function rarityOf(host: string, categories: [string, number][]): Promise<Map<string, number>> {
  const map = new Map<string, number>()
  for (const [category, rarity] of categories) {
    const pages = await wikiQuery(host, { generator: 'categorymembers', gcmtitle: `Category:${category}`, gcmlimit: '500', gcmnamespace: '0' }).catch(() => [])
    for (const page of pages) map.set(page.title.toLowerCase(), rarity)
  }
  return map
}

async function endfield(): Promise<Catalog> {
  const host = 'endfield.wiki.gg'
  const [units, weapons, sets, rarity] = await Promise.all([
    wikiFiles(host, 'Operator icons'),
    wikiFiles(host, 'Weapon icons'),
    wikiNames(host, 'Gear sets', / gear set$/i),
    rarityOf(host, [['6-star operators', 6], ['5-star operators', 5], ['4-star operators', 4]]),
  ])
  // A set has no picture of its own: use one of its gear pieces (armor first).
  const withIcons = await Promise.all(sets.filter((set) => set.n && !/^gear sets?$/i.test(set.n)).map(async (set) => {
    const pieces = await wikiNames(host, `${set.n} gear set`, /$^/).catch(() => [])
    const piece = pieces.find((entry) => /armor|plate|vest|suit|jacket/i.test(entry.n)) ?? pieces[0]
    if (!piece) {
      // No piece list: look for picture files named after the set instead.
      const prefix = set.n.replace(/\s*[αβγδ]$/, '')
      const query = new URLSearchParams({ action: 'query', format: 'json', list: 'allimages', aiprefix: prefix, ailimit: '30' })
      const found = await get<{ query: { allimages: { name: string; url: string }[] } }>(`https://${host}/api.php?${query}`).catch(() => null)
      const images = (found?.query.allimages ?? []).filter((image) => !/formula|icon|banner/i.test(image.name))
      const pick = images.find((image) => /armor|plate|vest/i.test(image.name)) ?? images[0]
      return pick ? { ...set, i: pick.url } : set
    }
    const files = await wikiQuery(host, { titles: `File:${piece.n}.png`, prop: 'imageinfo', iiprop: 'url', iiurlwidth: '120' }).catch(() => [])
    const info = files[0]?.imageinfo?.[0]
    return info ? { ...set, i: info.thumburl ?? info.url } : set
  }))
  // Weapon essences: one page per type, pictures named Flawless_Essence_<Type>.png.
  const essenceNames = (await wikiNames(host, 'Essences', /$^/).catch(() => []))
    .map((entry) => entry.n.replace(/^\w+ Essence: /, '')).filter((name, index, all) => name && all.indexOf(name) === index)
  const essenceFiles = essenceNames.length
    ? await wikiQuery(host, { titles: essenceNames.map((name) => `File:Flawless Essence ${name}.png`).join('|'), prop: 'imageinfo', iiprop: 'url', iiurlwidth: '120' }).catch(() => [])
    : []
  const essenceIcon = new Map(essenceFiles.map((page) => [page.title.replace(/^File:Flawless Essence /, '').replace(/\.png$/, ''), page.imageinfo?.[0]]))
  const extras = essenceNames.map((name) => {
    const info = essenceIcon.get(name)
    return { n: name, i: info ? info.thumburl ?? info.url : '' }
  })
  return {
    extras: byName(extras),
    sets: byName(withIcons),
    units: byName(units.map((unit) => ({ ...unit, r: rarity.get(unit.n.toLowerCase()) ?? rarity.get(unit.n.replace(/ \(.*\)$/, '').toLowerCase()) }))),
    weapons: byName(weapons),
  }
}

const wikiGames: Record<string, [string, string, string?]> = {
  nikke: ['nikke-goddess-of-victory-international.fandom.com', 'Playable characters'],
  gf2: ['iopwiki.com', 'GFL2 Dolls'],
  czn: ['chaos-zero-nightmare.fandom.com', 'Playable Characters'],
  nte: ['neverness-to-everness.fandom.com', 'Playable Characters', 'Arcs'],
  p5x: ['megamitensei.fandom.com', 'Phantom Thieves (P5X)'],
}

/** Rarity categories on each wiki, mapped to 5 (top) / 4 / 3. */
const wikiRarity: Record<string, [string, number][]> = {
  nikke: [['SSR', 5], ['SR', 4], ['R', 3]],
  gf2: [['GFL2 Elite Dolls', 5], ['GFL2 Standard Dolls', 4]],
}

async function fromWiki(game: string): Promise<Catalog> {
  const [host, category, weaponCategory] = wikiGames[game]
  const rarity = wikiRarity[game] ? await rarityOf(host, wikiRarity[game]) : new Map<string, number>()
  const units = (await wikiPages(host, category))
    .map((unit) => {
      const n = unit.n.replace(/ \((GFL2|P5X|NIKKE|character|Exilium)\)$/i, '')
      return { ...unit, n, r: rarity.get(unit.n.toLowerCase()) ?? rarity.get(n.toLowerCase()) }
    })
    .filter((unit) => !/^(characters?|playable characters)$/i.test(unit.n))
  const weapons = weaponCategory ? await wikiPages(host, weaponCategory) : []
  // No rarity on the wiki: units that headlined a banner are top rarity, the rest the tier below.
  if (!wikiRarity[game]) {
    const headliners = new Set(fromSnapshot(game).units.map((unit) => unit.n.toLowerCase()))
    for (const unit of units) unit.r = headliners.has(unit.n.toLowerCase()) ? 5 : 4
  }
  return { units: byName(units), weapons: byName(weapons), sets: [] }
}

/** Other games: every unit that headlined a banner, with its banner icon. */
function fromSnapshot(game: string): Catalog {
  const file = `src/data/snapshots/${game}.json`
  if (!existsSync(file)) return { units: [], weapons: [], sets: [] }
  const banners = JSON.parse(readFileSync(file, 'utf8')) as { name: string; imageUrl: string; portrait?: string; featured?: string[]; category?: string }[]
  const units: Entry[] = []
  for (const banner of banners) {
    if (banner.category === 'weapon') continue
    const names = banner.featured?.length === 1 ? banner.featured : banner.featured?.length ? [] : [banner.name]
    for (const name of names) if (banner.imageUrl) units.push({ n: name, i: banner.imageUrl })
  }
  return { units: byName(units), weapons: [], sets: [] }
}

const builders: Record<string, () => Promise<Catalog>> = {
  genshin, hsr, zzz, wuwa, arknights, ba, fgo, endfield,
  ...Object.fromEntries(Object.keys(wikiGames).map((game) => [game, () => fromWiki(game)])),
}

mkdirSync(OUT, { recursive: true })
const games = readdirSync('src/data/snapshots').map((file) => file.replace('.json', ''))
for (const game of games) {
  const path = `${OUT}/${game}.json`
  try {
    const catalog = builders[game] ? await builders[game]() : fromSnapshot(game)
    if (catalog.units.length === 0) throw new Error('no units')
    // Keep known units from banners that the database does not list yet (brand-new characters).
    if (builders[game]) {
      const known = new Set(catalog.units.map((unit) => unit.n.toLowerCase()))
      for (const unit of fromSnapshot(game).units) if (!known.has(unit.n.toLowerCase())) catalog.units.push(unit)
    }
    // Wikis without rarity: units added from banner headliners are top rarity.
    if (wikiGames[game] && !wikiRarity[game]) for (const unit of catalog.units) unit.r ??= 5
    // iopwiki refuses requests from Vercel's servers: keep a copy of its pictures in public/img.
    for (const list of [catalog.units, catalog.weapons, catalog.sets, catalog.extras ?? []]) {
      for (const entry of list) {
        if (!/^https:\/\/iopwiki\.com\//.test(entry.i)) continue
        const file = `img/${game}/${entry.n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}.png`
        if (!existsSync(`public/${file}`)) {
          const response = await fetch(entry.i, { headers: { 'user-agent': 'Mozilla/5.0', referer: 'https://iopwiki.com/' } }).catch(() => null)
          if (response?.ok && (response.headers.get('content-type') ?? '').startsWith('image/png')) {
            mkdirSync(`public/img/${game}`, { recursive: true })
            writeFileSync(`public/${file}`, Buffer.from(await response.arrayBuffer()))
          }
        }
        if (existsSync(`public/${file}`)) entry.i = `/${file}`
      }
    }
    // Wiki pictures go through the site's /api/img cache: these wikis block hotlinked images.
    for (const list of [catalog.units, catalog.weapons, catalog.sets, catalog.extras ?? []]) {
      for (const entry of list) if (/^https:\/\/(static\.wikia\.nocookie\.net|endfield\.wiki\.gg|iopwiki\.com)\//.test(entry.i)) entry.i = `/api/img?u=${encodeURIComponent(entry.i)}`
    }
    const json = JSON.stringify(catalog)
    if (!existsSync(path) || readFileSync(path, 'utf8') !== json) writeFileSync(path, json)
    console.log(`${game.padEnd(10)} units ${catalog.units.length}, weapons ${catalog.weapons.length}, sets ${catalog.sets.length}`)
  } catch (error) {
    console.log(`${game.padEnd(10)} kept old catalog (${(error as Error).message})`)
  }
}
