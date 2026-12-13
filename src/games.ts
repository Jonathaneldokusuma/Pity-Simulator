import type { LiveGame } from './liveBanners'
import { loadSnapshot } from './liveBanners'

export type BuildText = 'mainStats' | 'substats' | 'skills'

/** The three free-text lines of a build, named the way each game talks about them. Missing = hidden. */
export type BuildField = { key: BuildText; label: string; placeholder: string }

export type GameInfo = {
  id: LiveGame
  name: string
  short: string
  accent: string
  /** What this game calls its weapon slot and its gear sets ('' when the game has none). */
  weapon: string
  sets: string
  unit: string
  fields: BuildField[]
  /** A game-specific extra pick list (Endfield weapon essences). */
  extra?: string
  weaponHint?: string
  setsHint?: string
}

const field = (key: BuildText, label: string, placeholder: string): BuildField => ({ key, label, placeholder })

export const GAMES: GameInfo[] = [
  {
    id: 'genshin', name: 'Genshin Impact', short: 'Genshin', accent: '#2f80ed', unit: 'Character', weapon: 'Weapons', sets: 'Artifact sets',
    fields: [field('mainStats', 'Main stats', 'Sands: ATK% · Goblet: Pyro DMG · Circlet: Crit'), field('substats', 'Substats', 'Crit Rate = Crit DMG > Energy Recharge > ATK%'), field('skills', 'Talent priority', 'Burst > Skill > Normal Attack')],
  },
  {
    id: 'hsr', name: 'Honkai: Star Rail', short: 'Star Rail', accent: '#c8553d', unit: 'Character', weapon: 'Light Cones', sets: 'Relics & Planar Ornaments',
    fields: [field('mainStats', 'Main stats', 'Body: Crit DMG · Feet: SPD · Sphere: Quantum DMG · Rope: ATK%'), field('substats', 'Substats', 'SPD to 134 > Crit Rate = Crit DMG > ATK%'), field('skills', 'Trace priority', 'Ultimate > Skill > Talent > Basic ATK')],
  },
  {
    id: 'zzz', name: 'Zenless Zone Zero', short: 'ZZZ', accent: '#ffb703', unit: 'Agent', weapon: 'W-Engines', sets: 'Drive Disc sets',
    fields: [field('mainStats', 'Disc main stats', 'Disc 4: Crit · Disc 5: Electric DMG · Disc 6: ATK%'), field('substats', 'Substats', 'Crit Rate = Crit DMG > ATK% > PEN'), field('skills', 'Skill priority', 'Core > Chain/Ultimate > Special > Basic > Dodge > Assist')],
  },
  {
    id: 'wuwa', name: 'Wuthering Waves', short: 'WuWa', accent: '#0d9488', unit: 'Resonator', weapon: 'Weapons', sets: 'Echo sets',
    fields: [field('mainStats', 'Main echo & stats', '4-cost: Crit · 3-cost: Element DMG ×2 · 1-cost: ATK%'), field('substats', 'Substats', 'Crit Rate = Crit DMG > Energy Regen > ATK%'), field('skills', 'Skill priority', 'Forte Circuit > Liberation > Skill > Basic > Intro')],
  },
  {
    id: 'arknights', name: 'Arknights', short: 'Arknights', accent: '#3b82f6', unit: 'Operator', weapon: 'Module', sets: '',
    weaponHint: 'e.g. X module, stage 3',
    fields: [field('mainStats', 'Recommended skill', 'S3 for burst damage, S2 for sustained'), field('skills', 'Mastery priority', 'S3 M3 > S2 M3 > S1 M1'), field('substats', 'Promotion & potential', 'E2 Lv 90 · potential 1 is enough')],
  },
  {
    id: 'endfield', name: 'Arknights: Endfield', short: 'Endfield', accent: '#f2c94c', unit: 'Operator', weapon: 'Weapons', sets: 'Gear sets', extra: 'Weapon essences',
    fields: [field('substats', 'Essence stats', 'Attribute: Agility · Secondary: Crit Rate · Skill: Assault'), field('mainStats', 'Gear stats', 'Armor: Strength · Gloves: Crit Rate'), field('skills', 'Skill priority', 'Ultimate > Combo Skill > Battle Skill')],
  },
  {
    id: 'nte', name: 'Neverness to Everness', short: 'NTE', accent: '#ff5c8a', unit: 'Character', weapon: 'Arcs', sets: 'Gear sets',
    fields: [field('mainStats', 'Main stats', 'Crit Rate / Crit DMG'), field('substats', 'Substats', 'Crit > ATK%'), field('skills', 'Skill priority', 'Ultimate > Skill > Basic')],
  },
  {
    id: 'ba', name: 'Blue Archive', short: 'Blue Archive', accent: '#38bdf8', unit: 'Student', weapon: 'Unique weapon & gear', sets: '',
    weaponHint: 'e.g. UE 30, T8 Hat, T8 Gloves',
    fields: [field('skills', 'Skill priority', 'EX > Normal > Passive > Sub'), field('mainStats', 'Equipment priority', 'Hat > Gloves > Watch'), field('substats', 'Star level & bond', '5★ with UE 40 recommended')],
  },
  {
    id: 'nikke', name: 'Goddess of Victory: NIKKE', short: 'NIKKE', accent: '#ef4444', unit: 'Nikke', weapon: 'Favorite item / Doll', sets: 'Cubes',
    weaponHint: 'e.g. Treasure, Doll SR 15', setsHint: 'e.g. Resilience Cube',
    fields: [field('mainStats', 'Overload lines', 'Elemental DMG, ATK, Max Ammo'), field('skills', 'Skill priority', 'Skill 1: 10 · Skill 2: 10 · Burst: 10'), field('substats', 'Collection & notes', 'Limit break 3 + core 7')],
  },
  {
    id: 'fgo', name: 'Fate/Grand Order', short: 'FGO', accent: '#d4a017', unit: 'Servant', weapon: 'Craft Essences', sets: 'Command Codes',
    setsHint: 'e.g. Spring Breeze',
    fields: [field('skills', 'Skill priority', 'S3 > S1 > S2'), field('mainStats', 'Append skills', 'Append 2 (NP charge) first'), field('substats', 'NP level & Fou', 'NP1 is fine · Fou ATK first')],
  },
  {
    id: 'gf2', name: 'Girls’ Frontline 2', short: 'GFL2', accent: '#f97316', unit: 'Doll', weapon: 'Weapons', sets: 'Attachment sets',
    fields: [field('mainStats', 'Attachment stats', 'ATK% · Crit Rate'), field('substats', 'Fortification (V-up)', 'V1 is the big spike'), field('skills', 'Skill priority', 'Ultimate > Skill 2 > Skill 1')],
  },
  {
    id: 'p5x', name: 'Persona 5: The Phantom X', short: 'P5X', accent: '#e11d48', unit: 'Thief', weapon: 'Weapons', sets: 'Revelation cards',
    fields: [field('mainStats', 'Card main stats', 'Sun: ATK% · Moon: Crit · Star: Element DMG'), field('substats', 'Substats', 'Crit Rate > Crit DMG > ATK%'), field('skills', 'Skill priority', 'Highlight > Skill 1 > Skill 2')],
  },
  {
    id: 'czn', name: 'Chaos Zero Nightmare', short: 'CZN', accent: '#a855f7', unit: 'Combatant', weapon: 'Partner', sets: 'Memory fragments',
    fields: [field('mainStats', 'Fragment main stats', 'Crit Rate / Crit DMG'), field('substats', 'Substats', 'Crit > ATK%'), field('skills', 'Card priority', 'Upgrade the attack cards first')],
  },
]

export const gameById = (id: string) => GAMES.find((game) => game.id === id)

const nameCache = new Map<LiveGame, Promise<string[]>>()

/** Unit names seen in a game's banner history, for name suggestions in forms. */
export function unitNames(game: LiveGame): Promise<string[]> {
  let pending = nameCache.get(game)
  if (!pending) {
    pending = loadSnapshot(game).then((banners) => {
      const names = new Set<string>()
      for (const banner of banners) {
        if (banner.category === 'weapon') continue
        for (const name of banner.featured?.length ? banner.featured : [banner.name]) names.add(name)
        for (const name of banner.fourStars ?? []) names.add(name)
      }
      return [...names].sort((a, b) => a.localeCompare(b))
    }).catch(() => [])
    nameCache.set(game, pending)
  }
  return pending
}

export type Route =
  | { page: 'sim' }
  | { page: 'admin' }
  | { page: 'builds' | 'teams'; game: LiveGame; item?: string }
  | { page: 'sets' | 'weapons'; game: LiveGame }
  | { page: 'guide'; id: number }
  | { page: 'forum'; board: string }
  | { page: 'thread'; id: number }
  | { page: 'user'; name: string }

/** Hash routes: #builds/hsr[/item], #sets/genshin, #weapons/zzz, #guide/12, #teams/zzz, #forum/general, #thread/7, #admin */
export function parseRoute(hash: string): Route {
  const [page, arg, extra] = hash.replace(/^#\/?/, '').split('/')
  const game = (gameById(arg ?? '')?.id ?? localStorage.getItem('pity-community-game') ?? 'genshin') as LiveGame
  switch (page) {
    case 'admin': return { page: 'admin' }
    case 'builds': return { page: 'builds', game: gameById(game) ? game : 'genshin', item: extra ? decodeURIComponent(extra) : undefined }
    case 'sets': return { page: 'sets', game: gameById(game) ? game : 'genshin' }
    case 'weapons': return { page: 'weapons', game: gameById(game) ? game : 'genshin' }
    case 'teams': return { page: 'teams', game: gameById(game) ? game : 'genshin' }
    case 'guide': return Number(arg) > 0 ? { page: 'guide', id: Number(arg) } : { page: 'sim' }
    case 'forum': return { page: 'forum', board: arg && (arg === 'general' || gameById(arg)) ? arg : 'general' }
    case 'user': return arg ? { page: 'user', name: decodeURIComponent(arg) } : { page: 'sim' }
    case 'thread': return Number(arg) > 0 ? { page: 'thread', id: Number(arg) } : { page: 'sim' }
    default: return { page: 'sim' }
  }
}
