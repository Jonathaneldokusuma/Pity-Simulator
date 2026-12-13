import type { LiveGame } from './liveBanners'
import { loadSnapshot } from './liveBanners'

export type GameInfo = {
  id: LiveGame
  name: string
  short: string
  accent: string
  /** What this game calls its weapon slot and its gear sets. */
  weapon: string
  sets: string
  unit: string
}

export const GAMES: GameInfo[] = [
  { id: 'genshin', name: 'Genshin Impact', short: 'Genshin', accent: '#2f80ed', weapon: 'Weapons', sets: 'Artifact sets', unit: 'Character' },
  { id: 'hsr', name: 'Honkai: Star Rail', short: 'Star Rail', accent: '#c8553d', weapon: 'Light Cones', sets: 'Relics & Planar Ornaments', unit: 'Character' },
  { id: 'zzz', name: 'Zenless Zone Zero', short: 'ZZZ', accent: '#ffb703', weapon: 'W-Engines', sets: 'Drive Disc sets', unit: 'Agent' },
  { id: 'wuwa', name: 'Wuthering Waves', short: 'WuWa', accent: '#0d9488', weapon: 'Weapons', sets: 'Echo sets', unit: 'Resonator' },
  { id: 'arknights', name: 'Arknights', short: 'Arknights', accent: '#3b82f6', weapon: 'Module', sets: 'Skill & potential', unit: 'Operator' },
  { id: 'endfield', name: 'Arknights: Endfield', short: 'Endfield', accent: '#f2c94c', weapon: 'Weapons', sets: 'Gear sets', unit: 'Operator' },
  { id: 'nte', name: 'Neverness to Everness', short: 'NTE', accent: '#ff5c8a', weapon: 'Weapons', sets: 'Gear sets', unit: 'Character' },
  { id: 'ba', name: 'Blue Archive', short: 'Blue Archive', accent: '#38bdf8', weapon: 'Unique weapon', sets: 'Equipment', unit: 'Student' },
  { id: 'nikke', name: 'Goddess of Victory: NIKKE', short: 'NIKKE', accent: '#ef4444', weapon: 'Favorite item', sets: 'Gear & cubes', unit: 'Nikke' },
  { id: 'fgo', name: 'Fate/Grand Order', short: 'FGO', accent: '#d4a017', weapon: 'Craft Essences', sets: 'Command codes', unit: 'Servant' },
  { id: 'gf2', name: 'Girls’ Frontline 2', short: 'GFL2', accent: '#f97316', weapon: 'Weapons', sets: 'Attachments', unit: 'Doll' },
  { id: 'p5x', name: 'Persona 5: The Phantom X', short: 'P5X', accent: '#e11d48', weapon: 'Weapons', sets: 'Revelation cards', unit: 'Thief' },
  { id: 'czn', name: 'Chaos Zero Nightmare', short: 'CZN', accent: '#a855f7', weapon: 'Partner', sets: 'Memory fragments', unit: 'Combatant' },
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
  | { page: 'builds' | 'teams'; game: LiveGame }
  | { page: 'guide'; id: number }
  | { page: 'forum'; board: string }
  | { page: 'thread'; id: number }

/** Hash routes: #builds/hsr, #guide/12, #teams/zzz, #forum/general, #thread/7, #admin */
export function parseRoute(hash: string): Route {
  const [page, arg] = hash.replace(/^#\/?/, '').split('/')
  const game = (gameById(arg ?? '')?.id ?? localStorage.getItem('pity-community-game') ?? 'genshin') as LiveGame
  switch (page) {
    case 'admin': return { page: 'admin' }
    case 'builds': return { page: 'builds', game: gameById(game) ? game : 'genshin' }
    case 'teams': return { page: 'teams', game: gameById(game) ? game : 'genshin' }
    case 'guide': return Number(arg) > 0 ? { page: 'guide', id: Number(arg) } : { page: 'sim' }
    case 'forum': return { page: 'forum', board: arg && (arg === 'general' || gameById(arg)) ? arg : 'general' }
    case 'thread': return Number(arg) > 0 ? { page: 'thread', id: Number(arg) } : { page: 'sim' }
    default: return { page: 'sim' }
  }
}
