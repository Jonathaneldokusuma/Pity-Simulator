import { useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, SyntheticEvent } from 'react'
import {
  BarChart3,
  Copy,
  Crown,
  Database,
  ExternalLink,
  LoaderCircle,
  RotateCcw,
  Target,
  Settings2,
  Sparkles,
  Ticket,
  WandSparkles,
  Pencil,
  Plus,
} from 'lucide-react'
import './styles.css'
import { sourcedCharacterBanners, sourcedWeaponBanners } from './genshinHistory'
import { starRailCharacterRecords, starRailWeaponRecords } from './starRailHistory'
import { starRailCharacterImages, starRailRewardImages } from './starRailAssets'
import { wuwaCharacterRecords, wuwaWeaponRecords } from './wuwaHistory'
import { coverFor, fetchLiveBanners, forgetOverrides, isUpcoming, loadSnapshot, presetToGame, splashUrl, versionLabel } from './liveBanners'
import { AccountButton, AuthModal, BannerEditor } from './account'
import { useAuth } from './session'
import PityLogo from './PityLogo'
import SiteNav from './SiteNav'
import { findEntry, useCatalog } from './catalog'
import type { LiveBanner, LiveGame } from './liveBanners'

type BannerRules = {
  id: string
  game: string
  banner: string
  bannerKind: 'character' | 'weapon'
  featuredName: string
  offBannerName: string
  featuredPool: string[]
  offBannerPool: string[]
  fourStarPool: string[]
  threeStarPool: string[]
  imageUrl: string
  bannerVersion?: string
  baseFiveRate: number
  softPityStart: number
  hardPity: number
  baseFourRate: number
  hardFourPity: number
  guaranteeRate: number
  hasGuarantee: boolean
  currencyName: string
  pullCost: number
  accent: string
  sourceName: string
  sourceUrl: string
  /** Display names for the top/mid/low rarity, e.g. ['6★', '5★', '4★'] */
  rarityNames?: [string, string, string]
  /** Short tag for the game tab */
  short?: string
  status?: 'new' | 'upcoming'
  /** Rules not confirmed from an official rates page */
  estimated?: boolean
  /** Free featured copy after this many pulls on one banner (spark / mileage); 0 = none */
  sparkAt?: number
  /** Genshin Capturing Radiance: a lost 50/50 can still win, and is forced after 3 losses in a row */
  radiance?: boolean
  /** Genshin Chronicled Wish: the player chooses a path target from the banner's pool */
  chronicled?: boolean
}

type BannerChoice = {
  id: string
  name: string
  featuredName: string
  imageUrl: string
  version: string
  phase?: number
  featuredFourStars: string[]
  featuredNames?: string[]
  imageUrls?: string[]
  isCollab?: boolean
  startAt?: string
  isLive?: boolean
  /** Official banner artwork */
  art?: string
  /** Full-size character art */
  portrait?: string
}

type GenshinDbCharacter = {
  name?: string
  rarity?: number | string
  version?: string
  images?: {
    hoyowiki_icon?: string
    icon?: string
  }
}

const defaultCharacterAsset = '/summon-prism.svg'
const genshinPrimogemAsset = '/genshin-primogem.png'
const currencyAssetByPreset: Record<string, string> = {
  'genshin-character': genshinPrimogemAsset,
  'star-rail-character': '/star-rail-stellar-jade.png',
  'zenless-signal': '/zenless-polychrome.svg',
  'wuwa-convene': '/wuthering-waves-astrite-official.png',
  arknights: '/currency/arknights-orundum.png',
  endfield: '/currency/endfield-oroberyl.png',
  'blue-archive': '/currency/ba-pyroxene.webp',
  fgo: '/currency/fgo-saint-quartz.png',
  p5x: '/currency/p5x-meta-jewel.png',
}
const genshinCharacterFourStarFallback = ['Xiangling', 'Barbara', 'Noelle', 'Fischl', 'Sucrose']
const genshinWeaponFourStarFallback = ['Favonius Sword', 'The Stringless', 'Dragon\'s Bane', 'The Bell', 'Sacrificial Bow']
const genshinStandardWeaponPool = ['Aquila Favonia', 'Skyward Blade', 'Skyward Pride', 'Skyward Harp', 'Skyward Atlas', 'Lost Prayer to the Sacred Winds', 'Amos\' Bow', 'Wolf\'s Gravestone']
const genshinWeaponThreeStarPool = ['Cool Steel', 'Raven Bow', 'White Iron Greatsword', 'Black Tassel', 'Magic Guide']
const starRailStandardLightConePool = ['Night on the Milky Way', 'In the Name of the World', 'Moment of Victory', 'Something Irreplaceable', 'But the Battle Isn\'t Over', 'Time Waits for No One', 'Sleep Like the Dead']
const starRailFourStarLightConePool = ['Good Night and Sleep Well', 'Memories of the Past', 'The Moles Welcome You', 'A Secret Vow', 'Dance! Dance! Dance!', 'Resolution Shines As Pearls of Sweat']
const starRailThreeStarPool = ['Arrows', 'Cornucopia', 'Collapsing Sky', 'Void', 'Chorus', 'Data Bank', 'Darting Arrow', 'Defense', 'Fine Fruit', 'Hidden Shadow', 'Lingering Tear', 'Loop', 'Mediation', 'Meshing Cogs', 'Multiplication', 'Mutual Demise', 'Passkey', 'Pioneering', 'Reminiscence', 'Sagacity', 'Shadowburn', 'Shattered Home', 'Sneering']
const starRailFourStarCharacterPool = ['March 7th', 'Dan Heng', 'Asta', 'Arlan', 'Herta', 'Hook', 'Natasha', 'Pela', 'Sampo', 'Serval', 'Sushang', 'Tingyun', 'Qingque', 'Luka', 'Lynx', 'Guinaifen', 'Misha', 'Xueyi', 'Gallagher', 'Moze', 'Yukong', 'Hanya']
const zenlessFourStarPool = ['Billy', 'Anby', 'Nicole', 'Ben', 'Corin', 'Anton', 'Lucy', 'Piper', 'Soukaku', 'Seth', 'Pulchra', 'Pan Yinhu']
const wuwaStandardWeaponPool = ['Ages of Harvest', 'Verity\'s Handle', 'Lustrous Razor', 'Emerald of Genesis', 'Static Mist']
const wuwaFourStarPool = ['Baizhi', 'Yangyang', 'Chixia', 'Sanhua', 'Mortefi', 'Danjin', 'Taoqi', 'Yuanwu', 'Aalto', 'Youhu', 'Baizhi']
const wuwaThreeStarPool = ['Originite: Type IV', 'Originite: Type II', 'Originite: Type I', 'Sword of Night', 'Training Broadblade']
const wuwaWeaponThreeStarPool = ['Originite: Type IV', 'Originite: Type II', 'Originite: Type I', 'Tyro Sword', 'Tyro Broadblade']
const wuwaCharacterRewardImages = new Map(
  ['Baizhi', 'Yangyang', 'Chixia', 'Sanhua', 'Mortefi', 'Danjin', 'Taoqi', 'Yuanwu', 'Aalto', 'Youhu']
    .map((name) => [name.toLowerCase(), `https://raw.githubusercontent.com/ryanbenson/wuthering-waves-assets/master/images/${name}.png`] as const),
)
const wuwaWeaponRewardImages = new Map([
  ['originite: type iv', 'OriginiteTypeIV'],
  ['originite: type ii', 'OriginiteTypeII'],
  ['originite: type i', 'OriginiteTypeI'],
  ['sword of night', 'SwordOfNight'],
  ['training broadblade', 'TrainingBroadblade'],
  ['tyro sword', 'TyroSword'],
  ['tyro broadblade', 'TyroBroadblade'],
].map(([name, asset]) => [name, `https://raw.githubusercontent.com/ryanbenson/wuthering-waves-assets/master/images/weapons/${asset}.png`] as const))
const collaborationNames = new Set(['aloy', 'archer', 'saber', 'rin tohsaka', 'gilgamesh', 'lucy', 'rebecca', 'lucilla'])

type PullResult = {
  id: string
  number: number
  rarity: 3 | 4 | 5
  name: string
  featured: boolean
  pityAt: number
  chance: number
  guaranteed: boolean
  imageUrl: string
  radiance?: boolean
  spark?: boolean
  /** How many copies of this unit the session holds after this pull */
  copies?: number
}

type Totals = {
  pulls: number
  fiveStars: number
  fourStars: number
  featured: number
  lostRateUps: number
  longestDry: number
  spent: number
}

type NumericRuleKey =
  | 'baseFiveRate'
  | 'softPityStart'
  | 'hardPity'
  | 'baseFourRate'
  | 'hardFourPity'
  | 'guaranteeRate'
  | 'pullCost'

const presets: BannerRules[] = [
  {
    id: 'genshin-character',
    game: 'Genshin Impact',
    banner: 'Character Event Wish',
    bannerKind: 'character',
    featuredName: 'Featured 5-star character',
    offBannerName: 'Standard 5-star character',
    featuredPool: ['Nahida', 'Furina', 'Yelan', 'Kazuha'],
    offBannerPool: ['Jean', 'Diluc', 'Mona', 'Keqing', 'Tighnari', 'Dehya', 'Qiqi'],
    fourStarPool: ['Xingqiu', 'Fischl', 'Bennett', 'Sucrose', 'Diona', 'Rosaria', 'Beidou'],
    threeStarPool: ["Traveler's Handy Sword", 'Slingshot', 'Magic Guide', "Sharpshooter's Oath", 'Black Tassel'],
    imageUrl: defaultCharacterAsset,
    baseFiveRate: 0.6,
    softPityStart: 74,
    hardPity: 90,
    baseFourRate: 5.1,
    hardFourPity: 10,
    guaranteeRate: 50,
    hasGuarantee: true,
    currencyName: 'Primogem',
    radiance: true,
    pullCost: 160,
    accent: '#2f80ed',
    sourceName: 'BannerHistory + genshin-db',
    sourceUrl: 'https://bannerhistory.app/en/genshin-banners',
  },
  {
    id: 'star-rail-character',
    game: 'Honkai: Star Rail',
    banner: 'Character Event Warp',
    bannerKind: 'character',
    featuredName: 'Limited 5-star character',
    offBannerName: 'Standard 5-star character',
    featuredPool: ['Acheron', 'Kafka', 'Firefly', 'Jingliu'],
    offBannerPool: ['Himeko', 'Bailu', 'Bronya', 'Welt', 'Yanqing', 'Clara', 'Gepard'],
    fourStarPool: ['March 7th', 'Dan Heng', 'Asta', 'Pela', 'Sampo', 'Tingyun', 'Xueyi'],
    threeStarPool: ['Generic light cone', 'Stellar scrap', 'Trailblazer salvage', 'Calibration unit'],
    imageUrl: defaultCharacterAsset,
    baseFiveRate: 0.6,
    softPityStart: 74,
    hardPity: 90,
    baseFourRate: 5.1,
    hardFourPity: 10,
    guaranteeRate: 50,
    hasGuarantee: true,
    currencyName: 'Stellar Jade',
    pullCost: 160,
    accent: '#c8553d',
    sourceName: 'StarRailRes',
    sourceUrl: 'https://github.com/Mar-7th/StarRailRes',
  },
  {
    id: 'zenless-signal',
    game: 'Zenless Zone Zero',
    banner: 'Exclusive Channel',
    bannerKind: 'character',
    featuredName: 'Exclusive S-rank agent',
    offBannerName: 'Standard S-rank agent',
    featuredPool: ['Ellen', 'Zhu Yuan', 'Jane Doe', 'Yanagi'],
    offBannerPool: ['Grace', 'Koleda', 'Lycaon', 'Nekomata', 'Rina', 'Soldier 11'],
    fourStarPool: ['Billy', 'Anby', 'Nicole', 'Ben', 'Corin', 'Anton', 'Seth'],
    threeStarPool: ['W-Engine scrap', 'Hollow material', 'Drive disc shard', 'Inter-Knot coupon'],
    imageUrl: defaultCharacterAsset,
    baseFiveRate: 0.6,
    softPityStart: 74,
    hardPity: 90,
    baseFourRate: 9.4,
    hardFourPity: 10,
    guaranteeRate: 50,
    hasGuarantee: true,
    currencyName: 'Polychrome',
    pullCost: 160,
    accent: '#ffb703',
    sourceName: 'BannerHistory (live)',
    sourceUrl: 'https://bannerhistory.app/en/zzz-banners',
  },
  {
    id: 'wuwa-convene',
    game: 'Wuthering Waves',
    banner: 'Featured Resonator Convene',
    bannerKind: 'character',
    featuredName: 'Featured 5-star resonator',
    offBannerName: 'Standard 5-star resonator',
    featuredPool: ['Jiyan', 'Changli', 'Zhezhi', 'Camellya'],
    offBannerPool: ['Verina', 'Lingyang', 'Calcharo', 'Encore', 'Jianxin'],
    fourStarPool: ['Danjin', 'Sanhua', 'Mortefi', 'Chixia', 'Baizhi', 'Yangyang', 'Taoqi'],
    threeStarPool: ['Tuner scrap', 'Weapon shell', 'Resonance dust', 'Casket material'],
    imageUrl: defaultCharacterAsset,
    baseFiveRate: 0.8,
    softPityStart: 66,
    hardPity: 80,
    baseFourRate: 6,
    hardFourPity: 10,
    guaranteeRate: 50,
    hasGuarantee: true,
    currencyName: 'Astrite',
    pullCost: 160,
    accent: '#0d9488',
    sourceName: 'Resonance REST API',
    sourceUrl: 'https://github.com/resonance-rest/api',
  },
]

const bannerHistory = (slug: string) => `https://bannerhistory.app/en/${slug}-banners`

const extraPresets: BannerRules[] = [
  {
    id: 'arknights', game: 'Arknights', short: 'AK', banner: 'Headhunting', bannerKind: 'character',
    featuredName: 'Rate-up 6★ operator', offBannerName: 'Standard 6★ operator',
    featuredPool: [], offBannerPool: ['Exusiai', 'SilverAsh', 'Siege', 'Eyjafjalla', 'Saria', 'Hoshiguma', 'Ifrit', 'Shining', 'Nightingale', 'Angelina', 'Thorns', 'Mudrock'],
    fourStarPool: ['Texas', 'Lappland', 'Ptilopsis', 'Specter', 'Projekt Red', 'Manticore', 'Liskarm', 'Nearl', 'Platinum', 'Meteorite'],
    threeStarPool: ['Gravel', 'Myrrh', 'Vermeil', 'Jessica', 'Shirayuki', 'Cutter', 'Gummy', 'Frostleaf'],
    imageUrl: defaultCharacterAsset, baseFiveRate: 2, softPityStart: 51, hardPity: 99, baseFourRate: 8, hardFourPity: 10,
    guaranteeRate: 50, hasGuarantee: false, currencyName: 'Orundum', pullCost: 600, accent: '#3b82f6',
    sourceName: 'BannerHistory', sourceUrl: bannerHistory('arknights'), rarityNames: ['6★', '5★', '4★'],
  },
  {
    id: 'endfield', game: 'Arknights: Endfield', short: 'EF', banner: 'Headhunting', bannerKind: 'character', status: 'new',
    featuredName: 'Rate-up 6★ operator', offBannerName: 'Standard 6★ operator',
    featuredPool: [], offBannerPool: [], fourStarPool: ['5★ operator'], threeStarPool: ['4★ operator'],
    imageUrl: defaultCharacterAsset, baseFiveRate: 0.8, softPityStart: 66, hardPity: 80, baseFourRate: 8, hardFourPity: 10,
    guaranteeRate: 50, hasGuarantee: false, currencyName: 'Oroberyl', pullCost: 500, sparkAt: 120, accent: '#f2c94c',
    sourceName: 'BannerHistory', sourceUrl: bannerHistory('endfield'), rarityNames: ['6★', '5★', '4★'], estimated: true,
  },
  {
    id: 'nte', game: 'Neverness to Everness', short: 'NTE', banner: 'Limited Banner', bannerKind: 'character', status: 'new',
    featuredName: 'Limited S-rank', offBannerName: 'Standard S-rank',
    featuredPool: [], offBannerPool: [], fourStarPool: ['A-rank character'], threeStarPool: ['B-rank item'],
    imageUrl: defaultCharacterAsset, baseFiveRate: 0.6, softPityStart: 74, hardPity: 90, baseFourRate: 6, hardFourPity: 10,
    guaranteeRate: 50, hasGuarantee: true, currencyName: 'Pull', pullCost: 1, accent: '#ff5c8a',
    sourceName: 'BannerHistory', sourceUrl: bannerHistory('nte'), rarityNames: ['S', 'A', 'B'], estimated: true,
  },
  {
    id: 'blue-archive', game: 'Blue Archive', short: 'BA', banner: 'Pick-up Recruitment', bannerKind: 'character',
    featuredName: 'Pick-up 3★ student', offBannerName: 'Other 3★ student',
    featuredPool: [], offBannerPool: [], fourStarPool: ['2★ student'], threeStarPool: ['1★ student'],
    imageUrl: defaultCharacterAsset, baseFiveRate: 3, softPityStart: 200, hardPity: 200, baseFourRate: 18.5, hardFourPity: 10,
    guaranteeRate: 23, hasGuarantee: false, currencyName: 'Pyroxene', pullCost: 120, sparkAt: 200, accent: '#38bdf8',
    sourceName: 'BannerHistory', sourceUrl: bannerHistory('ba'), rarityNames: ['3★', '2★', '1★'],
  },
  {
    id: 'nikke', game: 'Goddess of Victory: NIKKE', short: 'NK', banner: 'Limited Recruit', bannerKind: 'character',
    featuredName: 'Pick-up SSR Nikke', offBannerName: 'Other SSR Nikke',
    featuredPool: [], offBannerPool: [], fourStarPool: ['SR Nikke'], threeStarPool: ['R Nikke'],
    imageUrl: defaultCharacterAsset, baseFiveRate: 4, softPityStart: 200, hardPity: 200, baseFourRate: 43, hardFourPity: 10,
    guaranteeRate: 50, hasGuarantee: false, currencyName: 'Gem', pullCost: 300, sparkAt: 200, accent: '#ef4444',
    sourceName: 'BannerHistory', sourceUrl: bannerHistory('nikke'), rarityNames: ['SSR', 'SR', 'R'],
  },
  {
    id: 'fgo', game: 'Fate/Grand Order', short: 'FGO', banner: 'Pick-up Summon', bannerKind: 'character',
    featuredName: 'Pick-up SSR Servant', offBannerName: 'Other SSR',
    featuredPool: [], offBannerPool: [], fourStarPool: ['SR Servant / CE'], threeStarPool: ['R Servant / CE'],
    imageUrl: defaultCharacterAsset, baseFiveRate: 1, softPityStart: 330, hardPity: 330, baseFourRate: 3, hardFourPity: 10,
    guaranteeRate: 80, hasGuarantee: false, currencyName: 'Saint Quartz', pullCost: 3, accent: '#d4a017',
    sourceName: 'BannerHistory', sourceUrl: bannerHistory('fgo'), rarityNames: ['SSR', 'SR', 'R'],
  },
  {
    id: 'gf2', game: "Girls' Frontline 2", short: 'GF2', banner: 'Targeted Procurement', bannerKind: 'character',
    featuredName: 'Rate-up Elite Doll', offBannerName: 'Standard Elite Doll',
    featuredPool: [], offBannerPool: [], fourStarPool: ['Standard Doll'], threeStarPool: ['Weapon'],
    imageUrl: defaultCharacterAsset, baseFiveRate: 0.6, softPityStart: 58, hardPity: 80, baseFourRate: 6, hardFourPity: 10,
    guaranteeRate: 50, hasGuarantee: true, currencyName: 'Collapse Piece', pullCost: 150, accent: '#f97316',
    sourceName: 'BannerHistory', sourceUrl: bannerHistory('gf2'), rarityNames: ['SSR', 'SR', 'R'], estimated: true,
  },
  {
    id: 'p5x', game: 'Persona 5: The Phantom X', short: 'P5X', banner: 'Limited Contract', bannerKind: 'character',
    featuredName: 'Limited 5★ Phantom', offBannerName: 'Standard 5★ Phantom',
    featuredPool: [], offBannerPool: [], fourStarPool: ['4★ Phantom'], threeStarPool: ['3★ item'],
    imageUrl: defaultCharacterAsset, baseFiveRate: 0.8, softPityStart: 66, hardPity: 80, baseFourRate: 6, hardFourPity: 10,
    guaranteeRate: 50, hasGuarantee: true, currencyName: 'Meta Jewel', pullCost: 150, accent: '#e11d48',
    sourceName: 'BannerHistory', sourceUrl: bannerHistory('p5x'), estimated: true,
  },
  {
    id: 'czn', game: 'Chaos Zero Nightmare', short: 'CZN', banner: 'Limited Banner', bannerKind: 'character', status: 'new',
    featuredName: 'Limited 5★ combatant', offBannerName: 'Standard 5★ combatant',
    featuredPool: [], offBannerPool: [], fourStarPool: ['4★ combatant'], threeStarPool: ['3★ item'],
    imageUrl: defaultCharacterAsset, baseFiveRate: 1, softPityStart: 60, hardPity: 70, baseFourRate: 8, hardFourPity: 10,
    guaranteeRate: 50, hasGuarantee: true, currencyName: 'Pull', pullCost: 1, accent: '#a855f7',
    sourceName: 'BannerHistory', sourceUrl: bannerHistory('czn'), estimated: true,
  },
  {
    id: 'ananta', game: 'Ananta', short: 'AN', banner: 'Launch banner', bannerKind: 'character', status: 'upcoming',
    featuredName: 'Launch limited S-rank', offBannerName: 'Standard S-rank',
    featuredPool: [], offBannerPool: [], fourStarPool: ['A-rank character'], threeStarPool: ['B-rank item'],
    imageUrl: defaultCharacterAsset, baseFiveRate: 0.6, softPityStart: 74, hardPity: 90, baseFourRate: 6, hardFourPity: 10,
    guaranteeRate: 50, hasGuarantee: true, currencyName: 'Pull', pullCost: 1, accent: '#22c55e',
    sourceName: 'Estimated — not released', sourceUrl: 'https://bannerhistory.app/en', rarityNames: ['S', 'A', 'B'], estimated: true,
  },
  {
    id: 'azur-promilia', game: 'Azur Promilia', short: 'AP', banner: 'Launch banner', bannerKind: 'character', status: 'upcoming',
    featuredName: 'Launch limited 5★', offBannerName: 'Standard 5★',
    featuredPool: [], offBannerPool: [], fourStarPool: ['4★ character'], threeStarPool: ['3★ item'],
    imageUrl: defaultCharacterAsset, baseFiveRate: 0.6, softPityStart: 74, hardPity: 90, baseFourRate: 6, hardFourPity: 10,
    guaranteeRate: 50, hasGuarantee: true, currencyName: 'Pull', pullCost: 1, accent: '#06b6d4',
    sourceName: 'Estimated — not released', sourceUrl: 'https://bannerhistory.app/en', estimated: true,
  },
]

presets.push(...extraPresets)
presets[0].short = 'GI'
presets[1].short = 'HSR'
presets[2].short = 'ZZZ'
presets[3].short = 'WW'

// Banner categories per game. 'character'/'weapon' list real banners;
// 'pool' is a permanent banner with its own pool and rules.
type BannerCategory = {
  id: string
  label: string
  kind: 'character' | 'weapon' | 'pool'
  /** Which live banner list to show (LiveBanner.category); default 'character' */
  source?: string
  overrides?: Partial<BannerRules>
}

const standardCategory = (label = 'Standard'): BannerCategory => ({
  id: 'standard', label, kind: 'pool',
  overrides: { banner: `${label} banner`, guaranteeRate: 100, hasGuarantee: false, sparkAt: 0, radiance: false, chronicled: false },
})

/** Copy counter label per game: Genshin C0–C6, Star Rail E0–E6, Arknights Pot1–6, Endfield P0–P5... */
function copiesLabel(presetId: string, kind: 'character' | 'weapon', copies: number): string {
  if (copies < 1) return ''
  const capped = (prefix: string, base: number, max: number) => {
    const level = copies - 1 + base
    return level > max ? `${prefix}${max}+${level - max}` : `${prefix}${level}`
  }
  if (kind === 'weapon') {
    if (presetId === 'star-rail-character') return capped('S', 1, 5)
    return capped('R', 1, 5)
  }
  switch (presetId) {
    case 'genshin-character': return capped('C', 0, 6)
    case 'star-rail-character': return capped('E', 0, 6)
    case 'zenless-signal': return capped('M', 0, 6)
    case 'wuwa-convene': return capped('S', 0, 6)
    case 'arknights': return capped('Pot', 1, 6)
    case 'endfield': return capped('P', 0, 5)
    case 'fgo': return capped('NP', 1, 5)
    case 'gf2': return capped('V', 0, 6)
    case 'p5x': return capped('A', 0, 6)
    default: return `×${copies}`
  }
}

const categoriesByPreset: Record<string, BannerCategory[]> = {
  'genshin-character': [
    { id: 'character', label: 'Character Event', kind: 'character' },
    { id: 'weapon', label: 'Weapon', kind: 'weapon', overrides: { baseFiveRate: 0.7, softPityStart: 63, hardPity: 80, baseFourRate: 6, guaranteeRate: 75, radiance: false } },
    { id: 'chronicled', label: 'Chronicled', kind: 'character', source: 'chronicled', overrides: { radiance: false, chronicled: true } },
    standardCategory('Standard'),
  ],
  'star-rail-character': [
    { id: 'character', label: 'Character Warp', kind: 'character' },
    { id: 'weapon', label: 'Light Cone', kind: 'weapon', overrides: { baseFiveRate: 0.8, softPityStart: 66, hardPity: 80, baseFourRate: 6.6, guaranteeRate: 75 } },
    standardCategory('Stellar Warp'),
  ],
  'zenless-signal': [
    { id: 'character', label: 'Exclusive Channel', kind: 'character' },
    standardCategory('Stable Channel'),
  ],
  'wuwa-convene': [
    { id: 'character', label: 'Resonator', kind: 'character' },
    { id: 'weapon', label: 'Weapon', kind: 'weapon', overrides: { softPityStart: 66, hardPity: 80, guaranteeRate: 100, hasGuarantee: false } },
    standardCategory('Standard'),
  ],
  arknights: [
    { id: 'character', label: 'Headhunting', kind: 'character' },
    { id: 'limited', label: 'Limited', kind: 'character', source: 'limited', overrides: { guaranteeRate: 70, sparkAt: 300 } },
    standardCategory('Standard'),
  ],
  fgo: [
    { id: 'limited', label: 'Limited pick-up', kind: 'character', source: 'limited' },
    { id: 'character', label: 'Permanent pick-up', kind: 'character' },
    standardCategory('Story'),
  ],
}

function categoriesFor(presetId: string): BannerCategory[] {
  if (presetId === 'custom') return []
  return categoriesByPreset[presetId] ?? [{ id: 'character', label: 'Limited', kind: 'character' }, standardCategory('Standard')]
}

const rateKeys = ['baseFiveRate', 'softPityStart', 'hardPity', 'baseFourRate', 'hardFourPity', 'guaranteeRate', 'hasGuarantee', 'currencyName', 'pullCost', 'offBannerPool', 'offBannerName', 'sparkAt', 'radiance', 'chronicled'] as const

const customPreset: BannerRules = {
  id: 'custom',
  game: 'Custom Game',
  banner: 'Custom Banner',
  bannerKind: 'character',
  featuredName: 'Featured highest rarity',
  offBannerName: 'Off-banner highest rarity',
  featuredPool: ['Featured unit'],
  offBannerPool: ['Off-banner unit'],
  fourStarPool: ['4-star reward'],
  threeStarPool: ['3-star reward'],
  imageUrl: defaultCharacterAsset,
  baseFiveRate: 1,
  softPityStart: 70,
  hardPity: 90,
  baseFourRate: 8,
  hardFourPity: 10,
  guaranteeRate: 50,
  hasGuarantee: true,
  currencyName: 'Currency',
  pullCost: 1,
  accent: '#7c3aed',
  sourceName: 'Manual rules',
  sourceUrl: 'https://github.com/Jonathaneldokusuma/Pity-Simulator',
}

const genshinBanner = (id: string, version: string, phase: 1 | 2, names: string[], fourStars: string[]): BannerChoice => ({
  id, name: names.join(' + '), featuredName: names[0], featuredNames: names,
  version, phase, featuredFourStars: fourStars, imageUrl: defaultCharacterAsset,
  imageUrls: names.map(() => defaultCharacterAsset),
})

const genshinPhaseBanners: BannerChoice[] = [
  genshinBanner('6-7-p1', '6.7', 1, ['Sandrone', 'Citlali'], ['Beidou', 'Freminet', 'Diona']),
  genshinBanner('6-7-p2', '6.7', 2, ['Columbina', 'Raiden Shogun'], ['Jahoda', 'Ororon', 'Sethos']),
  genshinBanner('6-6-p1', '6.6', 1, ['Nicole', 'Durin'], ['Fischl', 'Prune', 'Razor']),
  genshinBanner('6-6-p2', '6.6', 2, ['Lohen', 'Mavuika'], ['Bennett', 'Xiangling', 'Mika']),
  genshinBanner('6-5-p1', '6.5', 1, ['Linnea', 'Chasca'], ['Illuga', 'Aino', 'Noelle']),
  genshinBanner('6-5-p2', '6.5', 2, ['Nefer', 'Lauma'], ['Xingqiu', 'Kirara', 'Jahoda']),
  genshinBanner('6-4-p1', '6.4', 1, ['Varka', 'Flins'], ['Bennett', 'Xiangling', 'Sucrose']),
  genshinBanner('6-4-p2', '6.4', 2, ['Skirk', 'Escoffier'], ['Dahlia', 'Candace', 'Charlotte']),
  genshinBanner('6-3-p1', '6.3', 1, ['Columbina', 'Ineffa'], ['Fischl', 'Sethos', 'Ifa']),
  genshinBanner('6-3-p2', '6.3', 2, ['Zibai', 'Neuvillette'], ['Illuga', 'Aino', 'Gorou']),
  genshinBanner('6-2-p1', '6.2', 1, ['Durin', 'Venti'], ['Jahoda', 'Bennett', 'Faruzan']),
  genshinBanner('6-2-p2', '6.2', 2, ['Varesa', 'Xilonen'], ['Iansan', 'Chevreuse', 'Gaming']),
  genshinBanner('6-1-p1', '6.1', 1, ['Nefer', 'Furina'], ['Xingqiu', 'Collei', 'Yaoyao']),
  genshinBanner('6-1-p2', '6.1', 2, ['Arlecchino', 'Zhongli'], ['Lan Yan', 'Rosaria', 'Yun Jin']),
  genshinBanner('5-0-p1', '5.0', 1, ['Mualani', 'Kazuha'], ['Kachina', 'Xinyan', 'Bennett']),
  genshinBanner('5-0-p2', '5.0', 2, ['Kinich', 'Raiden Shogun'], ['Thoma', 'Kujou Sara', 'Chevreuse']),
  genshinBanner('4-3-p2', '4.3', 2, ['Raiden Shogun', 'Yoimiya'], ['Chevreuse', 'Kujou Sara', 'Bennett']),
  genshinBanner('2-5-p2', '2.5', 2, ['Raiden Shogun', 'Sangonomiya Kokomi'], ['Bennett', 'Xinyan', 'Kujou Sara']),
  genshinBanner('2-1-p1', '2.1', 1, ['Raiden Shogun'], ['Kujou Sara', 'Xiangling', 'Sucrose']),
]

// Two rate-up characters share a phase, but they are still separate wishes.
// Keep one selectable card per 5-star so their pity simulations never merge.
const splitGenshinBanners = (phases: BannerChoice[]) => phases.flatMap((phase) =>
  (phase.featuredNames ?? [phase.featuredName]).map((name, index) => ({
    ...phase,
    id: `${phase.id}-${name.toLowerCase().replaceAll(' ', '-')}`,
    name,
    featuredName: name,
    featuredNames: [name],
    imageUrl: phase.imageUrls?.[index] ?? phase.imageUrl,
    imageUrls: [phase.imageUrls?.[index] ?? phase.imageUrl],
  })),
)

const manualGenshinCharacterBanners = splitGenshinBanners(genshinPhaseBanners)

function sourceBannerKey(name: string, version: string, phase: number) {
  return `${version}-${phase}-${name.toLowerCase().replace(/^kaedehara |^sangonomiya /, '')}`
}

const verifiedFourStars = new Map(
  manualGenshinCharacterBanners.map((choice) => [
    sourceBannerKey(choice.featuredName, choice.version, choice.phase ?? 1),
    choice.featuredFourStars,
  ]),
)

function sourceImageUrl(imageUrl: string) {
  return imageUrl.startsWith('/') ? `https://bannerhistory.app${imageUrl}` : imageUrl
}

const genshinCharacterBanners: BannerChoice[] = sourcedCharacterBanners.map((source) => ({
  ...source,
  phase: source.phase,
  imageUrl: sourceImageUrl(source.imageUrl),
  featuredFourStars: verifiedFourStars.get(sourceBannerKey(source.featuredName, source.version, source.phase)) ?? [],
  isCollab: collaborationNames.has(source.featuredName.toLowerCase()),
}))

const starRailCharacterBanners: BannerChoice[] = starRailCharacterRecords.map((source) => ({
  ...source,
  name: source.featuredName,
  featuredNames: [source.featuredName],
  featuredFourStars: [],
  imageUrl: starRailCharacterImages[source.featuredName.toLowerCase()] ?? source.imageUrl,
  isCollab: collaborationNames.has(source.featuredName.toLowerCase()),
}))

const starRailWeaponBanners: BannerChoice[] = starRailWeaponRecords.map((source) => ({
  ...source,
  name: source.featuredName,
  featuredNames: [source.featuredName],
  featuredFourStars: [],
}))

const wuwaCharacterBanners: BannerChoice[] = wuwaCharacterRecords.map((source) => ({
  ...source,
  name: source.featuredName,
  featuredNames: [source.featuredName],
  featuredFourStars: [],
  isCollab: collaborationNames.has(source.featuredName.toLowerCase()),
}))

const wuwaWeaponBanners: BannerChoice[] = wuwaWeaponRecords.map((source) => ({
  ...source,
  name: source.featuredName,
  featuredNames: [source.featuredName],
  featuredFourStars: [],
}))

// Different sources name some units differently; map them to one key.
const nameAliases: Record<string, string> = { raidenshogun: 'raiden', kazuha: 'kaedeharakazuha', kokomi: 'sangonomiyakokomi' }
const liveChoiceKey = (name: string, version: string) => {
  const key = name.toLowerCase().replace(/[^a-z0-9]/g, '')
  return `${version}|${nameAliases[key] ?? key}`
}

function liveToChoice(banner: LiveBanner): BannerChoice {
  return {
    id: banner.id,
    name: banner.name,
    featuredName: banner.featured?.[0] ?? banner.name,
    featuredNames: banner.featured ?? [banner.name],
    imageUrl: banner.imageUrl || defaultCharacterAsset,
    version: banner.version,
    phase: banner.phase,
    featuredFourStars: banner.fourStars ?? [],
    isCollab: banner.collab || collaborationNames.has(banner.name.toLowerCase()),
    startAt: banner.startAt,
    isLive: true,
    art: banner.art,
    portrait: banner.portrait,
  }
}

const startTime = (choice: BannerChoice) => Date.parse((choice.startAt ?? '').replace(' CST', '+08:00').replace(' UTC', 'Z').replace(' ', 'T')) || 0

/** The newest banner that has already started (falls back to the newest upcoming one). */
function newestChoice(choices: BannerChoice[]): BannerChoice | undefined {
  const released = choices.filter((choice) => !isUpcoming(choice))
  const pool = released.length > 0 ? released : choices
  return [...pool].sort((a, b) => startTime(b) - startTime(a) || sortVersions(a.version, b.version) || (b.phase ?? 0) - (a.phase ?? 0))[0]
}

// Curated lists win (they carry verified 4-stars); live data fills every gap
// and adds new/upcoming banners as soon as the source publishes them.
function mergeLiveChoices(base: BannerChoice[], live: LiveBanner[]): BannerChoice[] {
  const known = new Set(base.map((choice) => liveChoiceKey(choice.featuredName, choice.version)))
  const liveByKey = new Map(live.map((banner) => [liveChoiceKey(banner.name, banner.version), banner]))
  const extra = live.filter((banner) => !known.has(liveChoiceKey(banner.name, banner.version))).map(liveToChoice)
  return [...base.map((choice) => {
    const match = liveByKey.get(liveChoiceKey(choice.featuredName, choice.version))
    return {
      ...choice,
      startAt: choice.startAt ?? match?.startAt,
      art: choice.art ?? match?.art,
      portrait: choice.portrait ?? match?.portrait,
      featuredFourStars: choice.featuredFourStars.length > 0 ? choice.featuredFourStars : match?.fourStars ?? [],
    }
  }), ...extra]
    .sort((a, b) => sortVersions(a.version, b.version) || (b.phase ?? 0) - (a.phase ?? 0))
}

const bannerChoices: Record<string, BannerChoice[]> = {
  'genshin-character': genshinCharacterBanners,
  'star-rail-character': starRailCharacterBanners,
  'zenless-signal': [],
  'wuwa-convene': wuwaCharacterBanners,
}

const genshinWeaponPhaseBanners: BannerChoice[] = [
  { id: 'weapons-2-1-p1', name: 'Engulfing Lightning + The Unforged', featuredName: 'Engulfing Lightning', featuredNames: ['Engulfing Lightning', 'The Unforged'], version: '2.1', phase: 1, featuredFourStars: ['The Alley Flash', 'The Bell', 'The Stringless'], imageUrl: defaultCharacterAsset },
  { id: 'weapons-2-5-p2', name: 'Engulfing Lightning + Everlasting Moonglow', featuredName: 'Engulfing Lightning', featuredNames: ['Engulfing Lightning', 'Everlasting Moonglow'], version: '2.5', phase: 2, featuredFourStars: ['The Widsith', 'Favonius Lance', 'Eye of Perception'], imageUrl: defaultCharacterAsset },
  { id: 'weapons-3-3-p2', name: 'Engulfing Lightning + Haran Geppaku Futsu', featuredName: 'Engulfing Lightning', featuredNames: ['Engulfing Lightning', 'Haran Geppaku Futsu'], version: '3.3', phase: 2, featuredFourStars: ['Favonius Sword', 'Dragon\'s Bane', 'Favonius Warbow'], imageUrl: defaultCharacterAsset },
  { id: 'weapons-4-3-p2', name: 'Engulfing Lightning + Thundering Pulse', featuredName: 'Engulfing Lightning', featuredNames: ['Engulfing Lightning', 'Thundering Pulse'], version: '4.3', phase: 2, featuredFourStars: ['Lithic Spear', 'Akuoumaru', 'Rust'], imageUrl: defaultCharacterAsset },
  { id: 'weapons-5-0-p2', name: 'Engulfing Lightning + Fang of the Mountain King', featuredName: 'Engulfing Lightning', featuredNames: ['Engulfing Lightning', 'Fang of the Mountain King'], version: '5.0', phase: 2, featuredFourStars: ['Xiphos\' Moonlight', 'Sacrificial Greatsword', 'The Stringless'], imageUrl: defaultCharacterAsset },
]

const manualWeaponBannerChoices = splitGenshinBanners(genshinWeaponPhaseBanners)
const genshinWeaponBanners: BannerChoice[] = sourcedWeaponBanners.map((source) => ({
  ...source,
  phase: source.phase,
  imageUrl: sourceImageUrl(source.imageUrl),
  featuredFourStars: manualWeaponBannerChoices.find((choice) =>
    choice.featuredName === source.featuredName && choice.version === source.version && choice.phase === source.phase,
  )?.featuredFourStars ?? [],
}))
const weaponBannerChoices = genshinWeaponBanners
const weaponChoicesByPreset: Record<string, BannerChoice[]> = {
  'genshin-character': weaponBannerChoices,
  'star-rail-character': starRailWeaponBanners,
  'wuwa-convene': wuwaWeaponBanners,
}
const genshinWeaponReleaseVersions = new Map<string, string>([
  ['engulfing lightning', '2.1'],
  ['the unforged', '1.1'],
  ['everlasting moonglow', '2.1'],
  ['haran geppaku futsu', '2.6'],
  ['thundering pulse', '2.0'],
  ['fang of the mountain king', '5.0'],
  ['the alley flash', '1.0'],
  ['the bell', '1.0'],
  ['the stringless', '1.0'],
  ['the widsith', '1.0'],
  ['favonius lance', '1.0'],
  ['eye of perception', '1.0'],
  ['favonius sword', '1.0'],
  ["dragon's bane", '1.0'],
  ['favonius warbow', '1.0'],
  ['lithic spear', '1.3'],
  ['akuoumaru', '2.2'],
  ['rust', '1.0'],
  ["xiphos' moonlight", '3.1'],
  ['sacrificial greatsword', '1.0'],
])

// Keep every released patch selectable even when a source has not published a
// phase record yet. This prevents the picker from silently hiding versions.
const genshinVersions = Array.from(new Set(
  [...sourcedCharacterBanners, ...sourcedWeaponBanners].map((banner) => banner.version),
))

function sortVersions(first: string, second: string) {
  const firstParts = first.split('.').map(Number)
  const secondParts = second.split('.').map(Number)
  return (secondParts[0] || 0) - (firstParts[0] || 0) || (secondParts[1] || 0) - (firstParts[1] || 0)
}

const emptyTotals: Totals = {
  pulls: 0,
  fiveStars: 0,
  fourStars: 0,
  featured: 0,
  lostRateUps: 0,
  longestDry: 0,
  spent: 0,
}

const percentFormatter = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 2,
})

const numberFormatter = new Intl.NumberFormat('en-US')

function copyRules(rules: BannerRules): BannerRules {
  return { ...rules }
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max)
}

function normalizeRules(rules: BannerRules): BannerRules {
  const hardPity = Math.max(1, Math.round(rules.hardPity))
  const softPityStart = clamp(Math.round(rules.softPityStart), 1, hardPity)

  return {
    ...rules,
    game: rules.game.trim() || 'Custom Game',
    banner: rules.banner.trim() || 'Custom Banner',
    featuredName: rules.featuredName.trim() || 'Featured highest rarity',
    offBannerName: rules.offBannerName.trim() || 'Off-banner highest rarity',
    imageUrl: rules.imageUrl.trim(),
    baseFiveRate: clamp(rules.baseFiveRate, 0, 100),
    softPityStart,
    hardPity,
    baseFourRate: clamp(rules.baseFourRate, 0, 100),
    hardFourPity: Math.max(1, Math.round(rules.hardFourPity)),
    guaranteeRate: clamp(rules.guaranteeRate, 0, 100),
    pullCost: Math.max(0, Math.round(rules.pullCost)),
    accent: rules.accent || '#7c3aed',
  }
}

function formatPercent(value: number) {
  return `${percentFormatter.format(value)}%`
}

function pickRewardName(names: string[], fallback: string) {
  if (names.length === 0) {
    return fallback
  }

  return names[Math.floor(Math.random() * names.length)]
}

function getFiveStarChance(rules: BannerRules, pity: number) {
  const currentPull = pity + 1

  if (currentPull >= rules.hardPity) {
    return 100
  }

  if (currentPull < rules.softPityStart) {
    return rules.baseFiveRate
  }

  const softWindow = Math.max(1, rules.hardPity - rules.softPityStart + 1)
  const softProgress = (currentPull - rules.softPityStart + 1) / softWindow

  return clamp(rules.baseFiveRate + (100 - rules.baseFiveRate) * softProgress, 0, 100)
}

function getFourStarChance(rules: BannerRules, pity: number) {
  return pity + 1 >= rules.hardFourPity ? 100 : rules.baseFourRate
}

function splitList(value: string) {
  return value.split(',').map((item) => item.trim()).filter(Boolean)
}

/** Pity gauge: a ring that fills toward hard pity, with a spark at the end. */

function resultId(pullNumber: number) {
  return `${pullNumber}-${Math.random().toString(36).slice(2)}`
}

function handleImageFallback(event: SyntheticEvent<HTMLImageElement>) {
  event.currentTarget.dataset.character = 'false'
  event.currentTarget.src = '/summon-prism.svg'
}

function App() {
  const [selectedPresetId, setSelectedPresetId] = useState(presets[0].id)
  const [rules, setRules] = useState<BannerRules>(() => copyRules(presets[0]))
  const [pity5, setPity5] = useState(0)
  const [pity4, setPity4] = useState(0)
  const [guaranteed, setGuaranteed] = useState(false)
  const [totals, setTotals] = useState<Totals>(emptyTotals)
  const [lastBatch, setLastBatch] = useState<PullResult[]>([])
  const [history, setHistory] = useState<PullResult[]>([])
  // Session counters: Capturing Radiance loss streak, pulls toward spark, copies owned.
  const [lossStreak, setLossStreak] = useState(0)
  const [sparkCount, setSparkCount] = useState(0)
  const [owned, setOwned] = useState<Record<string, number>>({})
  const [chronicledTarget, setChronicledTarget] = useState('')
  const [copied, setCopied] = useState(false)
  const [selectedBannerId, setSelectedBannerId] = useState('6-7-p1')
  const [selectedBannerVersion, setSelectedBannerVersion] = useState('All versions')
  const [liveGenshinBanners, setLiveGenshinBanners] = useState(bannerChoices['genshin-character'])
  const [genshinImages, setGenshinImages] = useState<Map<string, string>>(
    () => new Map([
      ...sourcedWeaponBanners.map((item) => [item.featuredName.toLowerCase(), sourceImageUrl(item.imageUrl)] as const),
      ...starRailCharacterRecords.map((item) => [item.featuredName.toLowerCase(), item.imageUrl] as const),
      ...Object.entries(starRailCharacterImages),
      ...starRailWeaponRecords.map((item) => [item.featuredName.toLowerCase(), item.imageUrl] as const),
      ...wuwaCharacterRecords.map((item) => [item.featuredName.toLowerCase(), item.imageUrl] as const),
      ...wuwaWeaponRecords.map((item) => [item.featuredName.toLowerCase(), item.imageUrl] as const),
      ...wuwaCharacterRewardImages,
      ...wuwaWeaponRewardImages,
      ...Object.entries(starRailRewardImages),
    ]),
  )
  const [genshinReleaseVersions, setGenshinReleaseVersions] = useState<Map<string, string>>(new Map())
  const [selectedWishType, setSelectedWishType] = useState<'character' | 'weapon'>('character')
  const [selectedCategoryId, setSelectedCategoryId] = useState('character')
  const activeCategories = categoriesFor(selectedPresetId)
  const activeCategory = activeCategories.find((category) => category.id === selectedCategoryId) ?? activeCategories[0]
  const [sourceState, setSourceState] = useState<'idle' | 'loading' | 'loaded' | 'error'>('idle')
  const [sourceMessage, setSourceMessage] = useState('')
  const [liveByGame, setLiveByGame] = useState<Partial<Record<LiveGame, LiveBanner[]>>>({})
  const [liveStatus, setLiveStatus] = useState<Partial<Record<LiveGame, 'snapshot' | 'live'>>>({})
  const [bannerQuery, setBannerQuery] = useState('')

  useEffect(() => {
    const saved = localStorage.getItem('pity.game')
    const preset = presets.find((item) => item.id === saved)
    if (preset && preset.id !== presets[0].id) selectPreset(preset)
    // Restore the last game once on load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const activeGame = presetToGame[selectedPresetId]
  const activeGameLoaded = activeGame ? Boolean(liveByGame[activeGame]) : true

  // Load the active game's bundled snapshot, then try the live feed on top of it.
  const requestedGames = useRef(new Set<LiveGame>())
  const userPickedBanner = useRef(false)
  const { user } = useAuth()
  const [authOpen, setAuthOpen] = useState<string | null>(null)
  const [editorBanner, setEditorBanner] = useState<LiveBanner | 'new' | null>(null)

  // After an admin edit, reload the game with the fresh overrides.
  function reloadGame(game: LiveGame) {
    forgetOverrides(game)
    void fetchLiveBanners(game)
      .catch(() => loadSnapshot(game))
      .then((banners) => setLiveByGame((current) => ({ ...current, [game]: banners })))
  }

  function openEditor(target: LiveBanner | 'new') {
    if (!user) {
      setAuthOpen('Log in or create an account to add or edit banners.')
      return
    }
    setEditorBanner(target)
  }
  useEffect(() => {
    if (!activeGame || requestedGames.current.has(activeGame)) return
    requestedGames.current.add(activeGame)
    void loadSnapshot(activeGame).then((banners) => {
      setLiveByGame((current) => current[activeGame] ? current : { ...current, [activeGame]: banners })
      setLiveStatus((current) => ({ ...current, [activeGame]: 'snapshot' }))
    })
    void fetchLiveBanners(activeGame).then((banners) => {
      setLiveByGame((current) => ({ ...current, [activeGame]: banners }))
      setLiveStatus((current) => ({ ...current, [activeGame]: 'live' }))
    }).catch(() => undefined)
  }, [activeGame])

  // When a game's banner list arrives, select its latest released banner.
  useEffect(() => {
    if (!activeGame || selectedWishType !== 'character' || selectedBannerVersion !== 'All versions' || activeCategory?.kind === 'pool') return
    const choices = characterChoicesFor(selectedPresetId, activeCategory?.source)
    const newest = newestChoice(choices)
    // Follow the newest banner until the user picks one themselves.
    if (newest && newest.id !== selectedBannerId && (!userPickedBanner.current || !choices.some((choice) => choice.id === selectedBannerId))) {
      selectBanner(newest, 'character')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveByGame, selectedPresetId])

  function weaponChoicesFor(presetId: string): BannerChoice[] {
    const game = presetToGame[presetId]
    const live = game ? (liveByGame[game] ?? []).filter((banner) => banner.category === 'weapon') : []
    return live.length > 0 ? live.map(liveToChoice) : weaponChoicesByPreset[presetId] ?? []
  }

  function characterChoicesFor(presetId: string, source = 'character'): BannerChoice[] {
    const game = presetToGame[presetId]
    if (source !== 'character') {
      return game ? (liveByGame[game] ?? []).filter((banner) => banner.category === source).map(liveToChoice) : []
    }
    const base = presetId === 'genshin-character'
      ? liveGenshinBanners
      : presetId === 'star-rail-character' ? starRailCharacterBanners
        : presetId === 'wuwa-convene' ? wuwaCharacterBanners
          : bannerChoices[presetId] ?? []
    const live = (liveByGame[game] ?? []).filter((banner) => !banner.category || banner.category === 'character')
    return game ? mergeLiveChoices(base, live) : base
  }

  const activeRules = useMemo(() => normalizeRules(rules), [rules])
  const rulesIdRef = useRef(rules.id)
  useEffect(() => { rulesIdRef.current = rules.id }, [rules.id])
  const currencyAsset = currencyAssetByPreset[activeRules.id]
  const catalog = useCatalog(activeGame ?? '')
  const [rosterOpen, setRosterOpen] = useState<Record<string, boolean>>({})
  const nextFiveChance = useMemo(
    () => getFiveStarChance(activeRules, pity5),
    [activeRules, pity5],
  )
  const nextFourChance = useMemo(
    () => getFourStarChance(activeRules, pity4),
    [activeRules, pity4],
  )
  const themeStyle = {
    '--rule-accent': activeRules.accent,
  } as CSSProperties

  const fivePityProgress = clamp((pity5 / activeRules.hardPity) * 100, 0, 100)
  const fourPityProgress = clamp((pity4 / activeRules.hardFourPity) * 100, 0, 100)
  const averagePullsPerFive =
    totals.fiveStars > 0 ? (totals.pulls / totals.fiveStars).toFixed(1) : '-'
  const featuredRate =
    totals.fiveStars > 0 ? formatPercent((totals.featured / totals.fiveStars) * 100) : '-'
  const activeImageUrl = activeRules.imageUrl || '/summon-prism.svg'
  const activeBannerChoices = activeCategory?.kind === 'pool'
    ? []
    : selectedWishType === 'weapon'
      ? weaponChoicesFor(activeRules.id)
      : characterChoicesFor(activeRules.id, activeCategory?.source)
  const bannerVersions = activeRules.id === 'genshin-character'
    ? ['All versions', ...Array.from(new Set([...genshinVersions, ...activeBannerChoices.map((choice) => choice.version)])).sort(sortVersions)]
    : ['All versions', ...Array.from(new Set(activeBannerChoices.map((choice) => choice.version))).sort(sortVersions)]
  const normalizedQuery = bannerQuery.trim().toLowerCase()
  const visibleBannerChoices = (selectedBannerVersion === 'All versions'
    ? activeBannerChoices
    : activeBannerChoices.filter((choice) => choice.version === selectedBannerVersion))
    .filter((choice) => !normalizedQuery || choice.name.toLowerCase().includes(normalizedQuery))
  const hasVersionBanner = selectedBannerVersion === 'All versions' || visibleBannerChoices.length > 0

  function resetSession() {
    setPity5(0)
    setPity4(0)
    setGuaranteed(false)
    setTotals(emptyTotals)
    setLastBatch([])
    setHistory([])
    setLossStreak(0)
    setSparkCount(0)
    setOwned({})
  }

  function selectPreset(preset: BannerRules) {
    setSelectedPresetId(preset.id)
    userPickedBanner.current = false
    setBannerQuery('')
    try { localStorage.setItem('pity.game', preset.id) } catch { /* storage unavailable */ }
    setRules(copyRules(preset))
    resetSession()
    setSourceState('idle')
    setSourceMessage('')
    const firstChoice = newestChoice(characterChoicesFor(preset.id))
    if (firstChoice) {
      setSelectedBannerId(firstChoice.id)
      setRules((current) => ({
        ...current,
        banner: `${firstChoice.name} Banner`,
        featuredName: firstChoice.featuredName,
        featuredPool: firstChoice.featuredNames ?? [firstChoice.featuredName],
        fourStarPool: firstChoice.featuredFourStars,
        imageUrl: firstChoice.imageUrl,
        bannerVersion: firstChoice.version,
      }))
    } else setSelectedBannerId('')
    setSelectedBannerVersion('All versions')
    setSelectedWishType('character')
    setSelectedCategoryId('character')
  }

  function selectCategory(category: BannerCategory) {
    const preset = presets.find((item) => item.id === selectedPresetId)
    if (!preset) return
    setSelectedCategoryId(category.id)
    setSelectedBannerVersion('All versions')
    setBannerQuery('')
    const base = Object.fromEntries(rateKeys.map((key) => [key, preset[key]])) as Partial<BannerRules>
    if (category.kind === 'pool') {
      const standardPool = preset.offBannerPool.length > 0 ? preset.offBannerPool : [preset.offBannerName]
      setSelectedWishType('character')
      setSelectedBannerId('')
      setRules((current) => ({
        ...current,
        ...base,
        bannerKind: 'character',
        featuredName: preset.offBannerName,
        featuredPool: standardPool,
        fourStarPool: preset.fourStarPool,
        imageUrl: defaultCharacterAsset,
        bannerVersion: undefined,
        ...category.overrides,
      }))
      resetSession()
      return
    }
    const wishType = category.kind
    setSelectedWishType(wishType)
    const choices = wishType === 'character' ? characterChoicesFor(preset.id, category.source) : weaponChoicesFor(preset.id)
    const first = newestChoice(choices)
    setRules((current) => ({ ...current, ...base, ...category.overrides }))
    if (first) selectBanner(first, wishType)
    else resetSession()
  }

  function selectCustomPreset() {
    setSelectedPresetId('custom')
    setRules((current) => (current.id === 'custom' ? current : copyRules(customPreset)))
    resetSession()
    setSourceState('idle')
    setSourceMessage('')
  }

  function selectBanner(choice: BannerChoice, wishType = selectedWishType) {
    setSelectedBannerId(choice.id)
    setRules((current) => ({
      ...current,
      banner: `${choice.name} Banner`,
      bannerKind: wishType,
      featuredName: choice.featuredName,
      featuredPool: choice.featuredNames ?? [choice.featuredName],
      offBannerPool: wishType === 'weapon'
        ? activeRules.id === 'genshin-character'
          ? genshinStandardWeaponPool
          : activeRules.id === 'star-rail-character' ? starRailStandardLightConePool : wuwaStandardWeaponPool
        : current.offBannerPool,
      fourStarPool: choice.featuredFourStars,
      threeStarPool: activeRules.id === 'genshin-character' && wishType === 'weapon'
        ? genshinWeaponThreeStarPool
        : activeRules.id === 'star-rail-character'
          ? starRailThreeStarPool
          : activeRules.id === 'wuwa-convene'
            ? wishType === 'weapon' ? wuwaWeaponThreeStarPool : wuwaThreeStarPool
        : current.threeStarPool,
      imageUrl: choice.imageUrl,
      bannerVersion: choice.version,
    }))
    resetSession()
  }

  function changeBannerVersion(version: string) {
    setSelectedBannerVersion(version)
    const choices = version === 'All versions'
      ? activeBannerChoices
      : activeBannerChoices.filter((choice) => choice.version === version)
    if (choices[0]) {
      selectBanner(choices[0])
      return
    }
    setSelectedBannerId('')
    setRules((current) => ({
      ...current,
      banner: `${version} banner data unavailable`,
      bannerVersion: version,
      featuredName: 'No banner loaded',
      featuredPool: [],
      fourStarPool: [],
      imageUrl: defaultCharacterAsset,
    }))
    resetSession()
  }

  function getRewardImage(name: string) {
    const image = genshinImages.get(name.toLowerCase())
      || (activeGame ? liveByGame[activeGame]?.find((banner) => banner.name === name)?.imageUrl : '')
      || ''
    return image
      .replace('/icon/light_cone/', '/image/light_cone_portrait/')
      .replace(
        /^https:\/\/www\.starrailbuilds\.com\/hsr-assets\/SpriteOutput\/LightConeMediumIcon\/(\d+)\.png$/,
        'https://raw.githubusercontent.com/Mar-7th/StarRailRes/master/image/light_cone_portrait/$1.png',
      )
  }

  function isAvailableAtVersion(name: string, version: string | undefined) {
    if (!version || activeRules.id !== 'genshin-character') return true
    const releaseMap = selectedWishType === 'weapon' ? genshinWeaponReleaseVersions : genshinReleaseVersions
    const released = releaseMap.get(name.toLowerCase())
    if (!released) return true
    return sortVersions(released, version) >= 0
  }

  function availablePool(pool: string[], fallback: string | string[]) {
    const available = pool.filter((name) => isAvailableAtVersion(name, activeRules.bannerVersion))
    return available.length > 0 ? available : Array.isArray(fallback) ? fallback : [fallback]
  }

  useEffect(() => {
    void loadLiveSource()
    // The loader is intentionally run once when the simulator opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function loadLiveSource() {
    if (activeRules.id !== 'genshin-character') {
      const game = presetToGame[activeRules.id]
      if (!game) return
      setSourceState('loading')
      setSourceMessage('Refreshing banner history...')
      try {
        const banners = await fetchLiveBanners(game)
        setLiveByGame((current) => ({ ...current, [game]: banners }))
        setLiveStatus((current) => ({ ...current, [game]: 'live' }))
        setSourceState('loaded')
        setSourceMessage(`Loaded ${banners.length} banner records.`)
      } catch {
        setSourceState('error')
        setSourceMessage('Live feed unreachable; using the bundled snapshot.')
      }
      return
    }

    setSourceState('loading')
    setSourceMessage('Refreshing banner artwork and metadata...')

    try {
      async function fetchCharacters() {
        const response = await fetch(
          'https://genshin-db-api.vercel.app/api/v5/characters?query=names&matchCategories=true&verboseCategories=true&resultLanguage=English',
        )
        if (!response.ok) throw new Error('characters request failed')
        const payload: unknown = await response.json()
        return Array.isArray(payload)
          ? payload.filter((item): item is GenshinDbCharacter => typeof item === 'object' && item !== null)
          : []
      }

      async function fetchWeapons() {
        const response = await fetch(
          'https://genshin-db-api.vercel.app/api/v5/weapons?query=names&matchCategories=true&verboseCategories=true&resultLanguage=English',
        )
        if (!response.ok) return []
        const payload: unknown = await response.json()
        return Array.isArray(payload)
          ? payload.filter((item): item is GenshinDbCharacter => typeof item === 'object' && item !== null)
          : []
      }

      const characterRecords = await fetchCharacters()
      const weaponRecords = await fetchWeapons()
      const metadataByName = new Map(
        characterRecords
          .filter((item) => typeof item.name === 'string')
          .map((item) => [item.name?.toLowerCase(), item]),
      )
      const aliases: Record<string, string> = {
        kazuha: 'kaedehara kazuha',
        kokomi: 'sangonomiya kokomi',
        raiden: 'raiden shogun',
        chasca: 'chasca',
      }
      const characterBanners = genshinCharacterBanners.map((choice) => {
        const metadata = metadataByName.get((aliases[choice.featuredName.toLowerCase()] || choice.featuredName).toLowerCase())
        return {
          ...choice,
          imageUrl: metadata?.images?.hoyowiki_icon || metadata?.images?.icon || choice.imageUrl,
          imageUrls: (choice.featuredNames ?? [choice.featuredName]).map((name) => {
            const nameKey = aliases[name.toLowerCase()] || name
            const item = metadataByName.get(nameKey.toLowerCase())
            return item?.images?.hoyowiki_icon || item?.images?.icon || choice.imageUrl
          }),
        }
      })
      if (characterBanners.length === 0) throw new Error('Empty catalog returned')

      const imageMap = new Map([...characterRecords, ...weaponRecords].flatMap((item) => {
        if (!item.name) return []
        const image = item.images?.hoyowiki_icon || item.images?.icon
        return image ? [[item.name.toLowerCase(), image] as [string, string]] : []
      }))
      Object.entries(aliases).forEach(([label, canonical]) => {
        const image = imageMap.get(canonical.toLowerCase())
        if (image) imageMap.set(label, image)
      })
      setGenshinImages((current) => new Map([...current, ...imageMap]))
      const releaseMap = new Map(characterRecords.flatMap((item) => {
        if (!item.name || !item.version) return []
        return [[item.name.toLowerCase(), item.version.replace(/^version\s*/i, '')] as [string, string]]
      }))
      Object.entries(aliases).forEach(([label, canonical]) => {
        const version = releaseMap.get(canonical.toLowerCase())
        if (version) releaseMap.set(label, version)
      })
      setGenshinReleaseVersions(releaseMap)

      // Only refresh artwork/metadata; the banner selection stays on the newest banner.
      setLiveGenshinBanners(characterBanners)
      if (rulesIdRef.current === 'genshin-character') setSourceState('loaded')
    } catch {
      setSourceState('error')
      setSourceMessage('Could not reach the API. The built-in preset is still available.')
    }
  }

  function updateRule<K extends keyof BannerRules>(key: K, value: BannerRules[K]) {
    setSelectedPresetId('custom')
    setRules((current) => ({
      ...current,
      id: 'custom',
      [key]: value,
    }))
  }

  function updateNumericRule(key: NumericRuleKey, rawValue: string) {
    const nextValue = Number(rawValue)
    updateRule(key, Number.isFinite(nextValue) ? nextValue : 0)
  }

  function performPulls(requestedPulls: number, stopOnFeatured = false) {
    const runRules = activeRules
    const chronicled = runRules.chronicled && chronicledPath.length > 0
    const featuredPool = chronicled ? [pathTarget] : availablePool(runRules.featuredPool, runRules.featuredName)
    const chronicledRest = chronicledPath.filter((name) => name !== pathTarget)
    const offBannerPool = chronicled && chronicledRest.length > 0 ? chronicledRest : availablePool(runRules.offBannerPool, runRules.offBannerName)
    const fourStarFallback = runRules.id === 'genshin-character'
      ? selectedWishType === 'weapon' ? genshinWeaponFourStarFallback : genshinCharacterFourStarFallback
      : runRules.id === 'star-rail-character' && selectedWishType === 'weapon'
        ? starRailFourStarLightConePool
        : runRules.id === 'star-rail-character'
          ? starRailFourStarCharacterPool
          : runRules.id === 'wuwa-convene'
            ? wuwaFourStarPool
          : runRules.id === 'zenless-signal'
            ? zenlessFourStarPool
          : catalogFour.length > 0 ? catalogFour
          : presets.find((preset) => preset.id === runRules.id)?.fourStarPool ?? '4-star reward'
    // Placeholder pools ("SR Nikke", "2★ student") give way to the real roster from the catalog.
    const placeholderFour = catalogFour.length > 0 && runRules.fourStarPool.every((name) => !findEntry(catalog.units, name))
    const fourStarPool = availablePool(placeholderFour ? [] : runRules.fourStarPool, fourStarFallback)
    const threeStarPool = availablePool(
      runRules.threeStarPool,
      runRules.id === 'genshin-character' && selectedWishType === 'weapon'
        ? genshinWeaponThreeStarPool
        : runRules.id === 'star-rail-character' && selectedWishType === 'weapon'
          ? starRailThreeStarPool
          : runRules.id === 'wuwa-convene'
            ? selectedWishType === 'weapon' ? wuwaWeaponThreeStarPool : wuwaThreeStarPool
          : presets.find((preset) => preset.id === runRules.id)?.threeStarPool ?? '3-star reward',
    )
    const limit = stopOnFeatured ? 500 : requestedPulls
    const batch: PullResult[] = []
    let nextPity5 = pity5
    let nextPity4 = pity4
    let nextGuaranteed = guaranteed
    let nextLossStreak = lossStreak
    let nextSpark = sparkCount
    const nextOwned = { ...owned }
    const gain = (name: string) => {
      nextOwned[name] = (nextOwned[name] ?? 0) + 1
      return nextOwned[name]
    }
    const nextTotals = { ...totals }

    for (let index = 0; index < limit; index += 1) {
      const pullNumber = nextTotals.pulls + 1
      const fiveChance = getFiveStarChance(runRules, nextPity5)
      const hitFiveStar = Math.random() * 100 < fiveChance

      nextTotals.pulls += 1
      nextTotals.spent += runRules.pullCost

      // Spark / mileage: a free featured copy once the banner's pull count reaches the threshold.
      let sparkedNow = false
      if (runRules.sparkAt && nextSpark < runRules.sparkAt) {
        nextSpark += 1
        if (nextSpark === runRules.sparkAt) {
          const sparkName = pickRewardName(featuredPool, runRules.featuredName)
          batch.push({
            id: resultId(pullNumber) + '-spark', number: pullNumber, rarity: 5, name: sparkName, featured: true,
            pityAt: 0, chance: 100, guaranteed: true, spark: true, copies: gain(sparkName),
            imageUrl: getRewardImage(sparkName) || runRules.imageUrl,
          })
          nextTotals.featured += 1
          sparkedNow = true
        }
      }

      if (hitFiveStar) {
        const pityAt = nextPity5 + 1
        const wasGuaranteed = runRules.hasGuarantee && nextGuaranteed
        let wonFeatured = wasGuaranteed || Math.random() * 100 < runRules.guaranteeRate
        // Capturing Radiance: forced win after 3 lost 50/50s in a row, otherwise a 10% save on a loss.
        let radiance = false
        if (runRules.radiance && !wasGuaranteed) {
          if (!wonFeatured && (nextLossStreak >= 3 || Math.random() < 0.1)) {
            wonFeatured = true
            radiance = true
          }
          nextLossStreak = radiance ? 0 : wonFeatured ? nextLossStreak : nextLossStreak + 1
        }

        const rewardName = wonFeatured
          ? pickRewardName(featuredPool, runRules.featuredName)
          : pickRewardName(offBannerPool, runRules.offBannerName)
        batch.push({
          radiance,
          copies: gain(rewardName),
          id: resultId(pullNumber),
          number: pullNumber,
          rarity: 5,
          name: rewardName,
          featured: wonFeatured,
          pityAt,
          chance: fiveChance,
          guaranteed: wasGuaranteed,
          imageUrl: getRewardImage(rewardName) || (wonFeatured ? runRules.imageUrl : ''),
        })

        nextTotals.fiveStars += 1
        nextTotals.featured += wonFeatured ? 1 : 0
        nextTotals.lostRateUps += wonFeatured ? 0 : 1
        nextTotals.longestDry = Math.max(nextTotals.longestDry, pityAt)
        nextPity5 = 0
        nextPity4 += 1
        nextGuaranteed = runRules.hasGuarantee ? !wonFeatured : false

        if (stopOnFeatured && (wonFeatured || sparkedNow)) {
          break
        }

        continue
      }

      nextPity5 += 1

      const fourChance = getFourStarChance(runRules, nextPity4)
      const hitFourStar = Math.random() * 100 < fourChance

      if (hitFourStar) {
        const rewardName = pickRewardName(fourStarPool, '4-star reward')
        batch.push({
          id: resultId(pullNumber),
          number: pullNumber,
          rarity: 4,
          name: rewardName,
          copies: gain(rewardName),
          featured: false,
          pityAt: nextPity4 + 1,
          chance: fourChance,
          guaranteed: false,
          imageUrl: getRewardImage(rewardName),
        })

        nextTotals.fourStars += 1
        nextPity4 = 0
      } else {
        const rewardName = pickRewardName(threeStarPool, '3-star reward')
        batch.push({
          id: resultId(pullNumber),
          number: pullNumber,
          rarity: 3,
          name: rewardName,
          featured: false,
          pityAt: 0,
          chance: 0,
          guaranteed: false,
          imageUrl: getRewardImage(rewardName),
        })

        nextPity4 += 1
      }
      if (stopOnFeatured && sparkedNow) break
    }

    setLossStreak(nextLossStreak)
    setSparkCount(nextSpark)
    setOwned(nextOwned)
    setPity5(nextPity5)
    setPity4(nextPity4)
    setGuaranteed(nextGuaranteed)
    setTotals(nextTotals)
    setLastBatch(batch.slice(-60))
    setHistory((current) => [...batch].reverse().concat(current).slice(0, 100))
  }

  async function copySummary() {
    const summary = [
      `${activeRules.game} - ${activeRules.banner}`,
      `Pulls: ${totals.pulls}`,
      `5-star: ${totals.fiveStars}`,
      `Featured: ${totals.featured}`,
      `Lost rate-up: ${totals.lostRateUps}`,
      `Current 5-star pity: ${pity5}/${activeRules.hardPity}`,
      `Guarantee: ${activeRules.hasGuarantee ? (guaranteed ? 'active' : 'not active') : 'off'}`,
      `Spent: ${numberFormatter.format(totals.spent)} ${activeRules.currencyName}`,
    ].join('\n')

    try {
      await navigator.clipboard.writeText(summary)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      setCopied(false)
    }
  }

  const rarityNames = activeRules.rarityNames ?? ['5★', '4★', '3★']
  const rarityName = (rarity: 3 | 4 | 5) => rarityNames[5 - rarity]
  const activePreset = presets.find((preset) => preset.id === selectedPresetId)
  const selectedChoice = activeBannerChoices.find((choice) => choice.id === selectedBannerId)
  const shownChoices = visibleBannerChoices.slice(0, 120)
  // Chronicled Wish: every featured unit of the same version/phase is a possible path.
  const chronicledPath = activeRules.chronicled && selectedChoice
    ? [...new Set(activeBannerChoices
      .filter((choice) => choice.version === selectedChoice.version && choice.phase === selectedChoice.phase)
      .flatMap((choice) => choice.featuredNames ?? [choice.featuredName]))]
    : []
  const pathTarget = chronicledPath.includes(chronicledTarget) ? chronicledTarget : selectedChoice?.featuredName ?? ''
  const unitKind: 'character' | 'weapon' = activeRules.bannerKind
  const collection = Object.entries(owned).sort((a, b) => b[1] - a[1])
  const gameStatus = activeGame ? liveStatus[activeGame] : undefined
  const kindLabel = activeRules.bannerKind === 'weapon'
    ? activeRules.id === 'star-rail-character' ? 'Light cone' : 'Weapon'
    : 'Character'
  const tabCover = (presetId: string) => {
    const game = presetToGame[presetId]
    const newest = game ? liveByGame[game]?.find((banner) => banner.imageUrl && (!banner.category || banner.category === 'character' || banner.category === 'limited')) : undefined
    return newest?.imageUrl || coverFor(presetId)
  }
  const catalogImage = (name: string) =>
    (unitKind === 'weapon' ? findEntry(catalog.weapons, name) ?? findEntry(catalog.units, name) : findEntry(catalog.units, name) ?? findEntry(catalog.weapons, name))?.i || ''
  const iconFor = (name: string) =>
    getRewardImage(name) || (selectedChoice && name === selectedChoice.featuredName ? selectedChoice.imageUrl : '') || findEntry(catalog.units, name)?.i || ''
  const stageIcon = selectedChoice?.imageUrl || iconFor(activeRules.featuredPool[0] ?? '') || ''
  const stageSplash = selectedChoice?.art || selectedChoice?.portrait || (stageIcon ? splashUrl(stageIcon) : '')
  const rosterFeatured = chronicledPath.length > 0 ? [pathTarget]
    : activeRules.featuredPool.length > 0 ? activeRules.featuredPool : [activeRules.featuredName]
  const selectedLiveBanner = activeGame ? liveByGame[activeGame]?.find((banner) => banner.id === selectedBannerId) : undefined
  const hasRateUpFour = activeRules.fourStarPool.length > 0
  // Rarity tiers in the game's character database, highest first (e.g. Arknights 6, 5, 4).
  const tiers = [...new Set(catalog.units.map((unit) => unit.r).filter((r): r is number => !!r))].sort((a, b) => b - a)
  const tierNames = (tier: number | undefined) => tier ? catalog.units.filter((unit) => unit.r === tier).map((unit) => unit.n) : []
  const presetFour = activePreset?.fourStarPool ?? []
  const catalogFour = activeRules.bannerKind === 'character' ? tierNames(tiers[1]) : []
  const rosterFour = hasRateUpFour ? activeRules.fourStarPool
    : catalogFour.length > presetFour.length ? catalogFour : presetFour
  const pooledStandard = availablePool(activeRules.offBannerPool, activeRules.offBannerName)
  const rosterStandard = pooledStandard

  return (
    <main className="app" data-game={selectedPresetId} style={themeStyle}>
      <header className="topbar">
        <a className="logo" href="/" aria-label="Gacha Hub home">
          <PityLogo />
          <span className="wordmark">gacha<b>hub</b></span>
        </a>
        <SiteNav active="sim" />
        <div className="top-actions">
          <AccountButton onLogin={() => setAuthOpen('')} />
          <button className="btn ghost" type="button" onClick={copySummary}>
            <Copy size={16} aria-hidden="true" />
            <span>{copied ? 'Copied' : 'Copy stats'}</span>
          </button>
          <button className="btn ghost" type="button" onClick={resetSession}>
            <RotateCcw size={16} aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>
      </header>

      <nav className="games" aria-label="Choose a game">
        {presets.map((preset) => (
          <button
            className={`game-tab ${selectedPresetId === preset.id ? 'active' : ''}`}
            key={preset.id}
            type="button"
            style={{ '--tab': preset.accent } as CSSProperties}
            onClick={() => selectPreset(preset)}
          >
            <span className="game-mark" aria-hidden="true">
              {tabCover(preset.id)
                ? <img src={tabCover(preset.id)} alt="" loading="lazy" />
                : preset.short ?? preset.game.slice(0, 2)}
            </span>
            <span className="game-name">{preset.game}</span>
            {preset.status && <span className={`game-flag ${preset.status}`}>{preset.status === 'new' ? 'New' : 'Upcoming'}</span>}
          </button>
        ))}
        <button
          className={`game-tab ${selectedPresetId === 'custom' ? 'active' : ''}`}
          type="button"
          style={{ '--tab': '#9ca3af' } as CSSProperties}
          onClick={selectCustomPreset}
        >
          <span className="game-mark" aria-hidden="true"><Settings2 size={16} /></span>
          <span className="game-name">Custom rules</span>
        </button>
      </nav>

      <div className="layout">
      <div className="col-main">
      <section className="stage" aria-labelledby="summon-heading">
        <div className="stage-art" data-splash={stageSplash ? 'true' : 'false'} data-art={selectedChoice?.art ? 'true' : 'false'}>
          {stageSplash ? (
            <img
              className="stage-splash"
              key={stageSplash}
              src={stageSplash}
              alt=""
              onError={(event) => {
                event.currentTarget.src = stageIcon
                event.currentTarget.className = 'stage-portrait'
              }}
            />
          ) : (
            <img
              className="stage-portrait"
              key={stageIcon || activeImageUrl}
              src={stageIcon || activeImageUrl}
              alt=""
              data-character={(stageIcon || activeImageUrl) !== defaultCharacterAsset ? 'true' : 'false'}
              onError={handleImageFallback}
            />
          )}
        </div>

        <div className="stage-info">
          <p className="stage-game">
            {activeRules.game}
            <span>{activeCategory?.label ?? kindLabel}</span>
          </p>
          <h1 id="summon-heading" className={(selectedChoice?.name ?? activeRules.featuredName).length > 16 ? 'long' : undefined}>{selectedChoice?.name ?? activeRules.featuredName}</h1>
          <p className="stage-meta">
            {selectedChoice
              ? <>{versionLabel(selectedChoice.version)}{selectedChoice.phase ? ` · Phase ${selectedChoice.phase}` : ''}{isUpcoming(selectedChoice) && <span className="tag soon">Upcoming</span>}{selectedChoice.isCollab && <span className="tag collab">Collab</span>}</>
              : activePreset?.status === 'upcoming'
                ? 'Not released yet. Simulating with estimated rules.'
                : activeGame && !activeGameLoaded ? 'Loading banners…' : activeRules.banner}
          </p>

          <div className="meters">
            <div className="meter-row">
              <span>{rarityName(5)} pity</span>
              <div className="bar" aria-hidden="true"><i style={{ width: `${fivePityProgress}%` }} /></div>
              <strong>{pity5}<small>/{activeRules.hardPity}</small></strong>
            </div>
            <div className="meter-row four">
              <span>{rarityName(4)} pity</span>
              <div className="bar" aria-hidden="true"><i style={{ width: `${fourPityProgress}%` }} /></div>
              <strong>{pity4}<small>/{activeRules.hardFourPity}</small></strong>
            </div>
            <p className="odds-line">
              Next pull: <b>{formatPercent(nextFiveChance)}</b> {rarityName(5)} · <b>{formatPercent(nextFourChance)}</b> {rarityName(4)} ·{' '}
              {guaranteed ? <b className="guaranteed">Next {rarityName(5)} is guaranteed featured</b> : <>Rate-up <b>{activeRules.radiance ? '~55' : activeRules.guaranteeRate}%</b>{activeRules.hasGuarantee ? ', guaranteed after a loss' : ''}</>}
            </p>
            {activeRules.radiance && (
              <p className="odds-line radiance">
                Capturing Radiance: lost 50/50 streak <b>{lossStreak}/3</b>{lossStreak >= 3 ? ' · next 50/50 is a guaranteed win' : ''}
              </p>
            )}
            {!!activeRules.sparkAt && (
              <div className="meter-row spark">
                <span>Spark</span>
                <div className="bar" aria-hidden="true"><i style={{ width: `${clamp((sparkCount / activeRules.sparkAt) * 100, 0, 100)}%` }} /></div>
                <strong>{sparkCount}<small>/{activeRules.sparkAt}</small></strong>
              </div>
            )}
            {chronicledPath.length > 1 && (
              <label className="chronicled-path">
                <span>Chronicled path</span>
                <select value={pathTarget} onChange={(event) => { setChronicledTarget(event.target.value); resetSession() }}>
                  {chronicledPath.map((name) => <option key={name} value={name}>{name}</option>)}
                </select>
              </label>
            )}
          </div>

          <div className="pulls">
            <button className="btn pull" type="button" disabled={!hasVersionBanner} onClick={() => performPulls(1)}>
              {currencyAsset ? <img className="cur" src={currencyAsset} alt="" /> : <Sparkles size={18} aria-hidden="true" />}
              <span>Pull ×1</span>
              <small>{numberFormatter.format(activeRules.pullCost)}</small>
            </button>
            <button className="btn pull" type="button" disabled={!hasVersionBanner} onClick={() => performPulls(10)}>
              {currencyAsset ? <img className="cur" src={currencyAsset} alt="" /> : <Sparkles size={18} aria-hidden="true" />}
              <span>Pull ×10</span>
              <small>{numberFormatter.format(activeRules.pullCost * 10)}</small>
            </button>
            <button className="btn pull gold" type="button" disabled={!hasVersionBanner} onClick={() => performPulls(1, true)}>
              <WandSparkles size={18} aria-hidden="true" />
              <span>Until featured</span>
            </button>
          </div>
          {activeRules.estimated && <p className="note">Rates are estimates. Change them under Advanced rules.</p>}
        </div>
      </section>

      {activeCategories.length > 0 && (
        <div className="cats" role="tablist" aria-label="Banner category">
          {activeCategories.map((category) => (
            <button
              key={category.id}
              type="button"
              role="tab"
              aria-selected={activeCategory?.id === category.id}
              className={activeCategory?.id === category.id ? 'active' : ''}
              onClick={() => selectCategory(category)}
            >
              {category.label}
            </button>
          ))}
        </div>
      )}

      <section className="picker" aria-label="Choose a banner">
        <div className="picker-bar">
          <h2>{activeCategory?.kind === 'pool' ? activeCategory.label : 'Banners'}</h2>
          <input
            id="banner-search"
            className="search"
            type="search"
            placeholder="Search banners"
            aria-label="Search banners"
            value={bannerQuery}
            onChange={(event) => setBannerQuery(event.target.value)}
          />
          <select id="banner-version" aria-label="Version" value={selectedBannerVersion} onChange={(event) => changeBannerVersion(event.target.value)}>
            {bannerVersions.map((version) => <option key={version} value={version}>{versionLabel(version)}</option>)}
          </select>
          {activeGame && (
            <div className="picker-edit">
              {selectedLiveBanner && (
                <button className="btn ghost" type="button" onClick={() => openEditor(selectedLiveBanner)} title="Fix this banner's details">
                  <Pencil size={15} aria-hidden="true" /><span>Edit banner</span>
                </button>
              )}
              <button className="btn ghost" type="button" onClick={() => openEditor('new')} title="Add a missing banner">
                <Plus size={15} aria-hidden="true" /><span>Add banner</span>
              </button>
            </div>
          )}
        </div>

        {shownChoices.length > 0 ? (
          <div className="choices">
            {shownChoices.map((choice) => (
              <button
                title={choice.name}
                className={`choice ${selectedBannerId === choice.id ? 'active' : ''}`}
                key={choice.id}
                type="button"
                onClick={() => {
                  userPickedBanner.current = true
                  selectBanner(choice)
                }}
              >
                <img src={choice.imageUrl} alt="" loading="lazy" onError={handleImageFallback} />
                <span className="choice-name">{choice.name}</span>
                <span className="choice-meta">
                  {isUpcoming(choice) && <span className="tag soon">Soon</span>}
                  {choice.isCollab && <span className="tag collab">Collab</span>}
                  {versionLabel(choice.version)}{choice.phase ? ` · P${choice.phase}` : ''}
                </span>
              </button>
            ))}
          </div>
        ) : (
          <p className="picker-empty">
            {activeCategory?.kind === 'pool'
              ? `${activeCategory.label} is a permanent banner. Its pool is listed in the roster.`
              : normalizedQuery
              ? `No banner matches "${bannerQuery}".`
              : activeGame && !activeGameLoaded
                ? 'Loading banner history…'
                : activePreset?.status === 'upcoming'
                  ? 'No banners yet. This game has not launched; pulls use estimated rules.'
                  : selectedPresetId === 'custom'
                    ? 'Custom mode: set your own rules below.'
                    : `No banner data for ${versionLabel(selectedBannerVersion)}.`}
          </p>
        )}
        {visibleBannerChoices.length > shownChoices.length && (
          <p className="picker-more">Showing {shownChoices.length} of {visibleBannerChoices.length}. Search or pick a version to narrow it down.</p>
        )}

        <div className="source">
          {activeGame && (
            <span className={`dot ${gameStatus ?? ''}`} aria-hidden="true" />
          )}
          <span>
            {activeGame
              ? `${liveByGame[activeGame]?.length ?? 0} banners · ${gameStatus === 'live' ? 'live from' : 'snapshot of'} `
              : 'Source: '}
            <a href={activeRules.sourceUrl} target="_blank" rel="noreferrer">
              {activeRules.sourceName} <ExternalLink size={12} aria-hidden="true" />
            </a>
          </span>
          {activeGame && (
            <button className="link-btn" type="button" onClick={loadLiveSource} disabled={sourceState === 'loading'}>
              {sourceState === 'loading' ? <LoaderCircle className="spin" size={14} aria-hidden="true" /> : <Database size={14} aria-hidden="true" />}
              Refresh
            </button>
          )}
          {sourceMessage && <small className={`source-msg ${sourceState}`}>{sourceMessage}</small>}
        </div>
      </section>

        <section className="card results" aria-labelledby="results-heading">
          <div className="card-head">
            <Crown size={18} aria-hidden="true" />
            <h2 id="results-heading">Latest pulls</h2>
            {lastBatch.length > 0 && <span className="count">{lastBatch.length}</span>}
          </div>
          {lastBatch.length === 0 ? (
            <div className="empty">
              <Sparkles size={26} aria-hidden="true" />
              <p>Your pulls land here. Try a 10-pull.</p>
            </div>
          ) : (
            <ol className="result-grid">
              {lastBatch.map((result) => (
                <li className={`result r${result.rarity} ${result.featured ? 'featured' : ''}`} key={result.id}>
                  <div className="result-art">
                    {(result.imageUrl || catalogImage(result.name)) && (
                      <img
                        src={result.imageUrl || catalogImage(result.name)}
                        alt=""
                        onError={(event) => {
                          event.currentTarget.hidden = true
                        }}
                      />
                    )}
                  </div>
                  <span className="result-rarity">{rarityName(result.rarity)}</span>
                  <strong>{result.name}{result.copies ? <em className="copies">{copiesLabel(activeRules.id, unitKind, result.copies)}</em> : null}</strong>
                  <small>
                    #{result.number}
                    {result.spark ? ' · spark' : result.rarity === 5 ? ` · pity ${result.pityAt}` : ''}
                    {result.radiance ? ' · Capturing Radiance!' : ''}
                    {result.rarity === 5 && !result.featured ? ' · lost rate-up' : ''}
                  </small>
                </li>
              ))}
            </ol>
          )}
          {collection.length > 0 && (
            <div className="collection">
              <h3>Obtained this session</h3>
              <ul>
                {collection.map(([name, count]) => (
                  <li key={name} title={`${count} cop${count === 1 ? 'y' : 'ies'}`}>
                    <span className="roster-icon">{iconFor(name) ? <img src={iconFor(name)} alt="" loading="lazy" onError={(event) => { event.currentTarget.hidden = true }} /> : name.slice(0, 1)}</span>
                    <span>{name}</span>
                    <b>{copiesLabel(activeRules.id, unitKind, count)}</b>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>


      <details className="card rules">
        <summary>
          <Settings2 size={18} aria-hidden="true" />
          <h2>Advanced rules</h2>
          <span className="summary-hint">{activeRules.baseFiveRate}% base · soft {activeRules.softPityStart} · hard {activeRules.hardPity}</span>
        </summary>
        <div className="rules-grid">
          {([
            ['baseFiveRate', `${rarityName(5)} base %`, '0.1'],
            ['softPityStart', 'Soft pity from', '1'],
            ['hardPity', 'Hard pity', '1'],
            ['baseFourRate', `${rarityName(4)} base %`, '0.1'],
            ['hardFourPity', `${rarityName(4)} pity`, '1'],
            ['guaranteeRate', 'Rate-up %', '1'],
            ['pullCost', 'Cost per pull', '1'],
          ] as [NumericRuleKey, string, string][]).map(([key, label, step]) => (
            <label key={key}>
              <span>{label}</span>
              <input id={`rule-${key}`} type="number" min="0" step={step} value={rules[key]} onChange={(event) => updateNumericRule(key, event.target.value)} />
            </label>
          ))}
          <label>
            <span>Currency</span>
            <input id="rule-currency" value={rules.currencyName} onChange={(event) => updateRule('currencyName', event.target.value)} />
          </label>
          <label className="wide">
            <span>Featured pool (comma separated)</span>
            <input id="rule-featured" value={rules.featuredPool.join(', ')} onChange={(event) => updateRule('featuredPool', splitList(event.target.value))} />
          </label>
          <label className="wide">
            <span>Off-banner pool</span>
            <input id="rule-offbanner" value={rules.offBannerPool.join(', ')} onChange={(event) => updateRule('offBannerPool', splitList(event.target.value))} />
          </label>
          <label className="wide">
            <span>{rarityName(4)} pool</span>
            <input id="rule-four" value={rules.fourStarPool.join(', ')} onChange={(event) => updateRule('fourStarPool', splitList(event.target.value))} />
          </label>
          <label className="wide">
            <span>Image URL</span>
            <input id="rule-image" type="url" placeholder="https://..." value={rules.imageUrl} onChange={(event) => updateRule('imageUrl', event.target.value)} />
          </label>
          <label className="check">
            <input id="rule-guarantee" type="checkbox" checked={rules.hasGuarantee} onChange={(event) => updateRule('hasGuarantee', event.target.checked)} />
            <span>Guarantee the featured unit after losing a rate-up</span>
          </label>
        </div>
      </details>

      {history.length > 0 && (
        <section className="card history" aria-labelledby="history-heading">
          <div className="card-head">
            <RotateCcw size={18} aria-hidden="true" />
            <h2 id="history-heading">History</h2>
            <span className="count">{history.length}</span>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Pull</th><th>Rarity</th><th>Reward</th><th>Pity</th></tr>
              </thead>
              <tbody>
                {history.map((result) => (
                  <tr key={result.id} className={`r${result.rarity}`}>
                    <td>#{result.number}</td>
                    <td>{rarityName(result.rarity)}</td>
                    <td>{result.name}</td>
                    <td>{result.rarity === 5 ? result.pityAt : '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      </div>

      <aside className="col-side">
        <section className="card roster" aria-labelledby="roster-heading">
          <div className="card-head">
            <Target size={18} aria-hidden="true" />
            <h2 id="roster-heading">Banner roster</h2>
          </div>
          {([
            ['Featured ' + rarityName(5), rosterFeatured, 'r5'],
            [hasRateUpFour ? 'Rate-up ' + rarityName(4) : `${rarityName(4)} pool (rate-ups not published for this banner)`, rosterFour, hasRateUpFour ? 'r4' : 'r4 unknown'],
            [activeCategory?.kind === 'pool' ? 'Also in pool' : 'Standard ' + rarityName(5) + ' (lose rate-up)', activeCategory?.kind === 'pool' ? [] : rosterStandard, 'std'],
          ] as [string, string[], string][]).filter(([, names]) => names.length > 0).map(([title, names, tone]) => (
            <div className={`roster-group ${tone}`} key={title}>
              <h3>{title}</h3>
              <ul>
                {(rosterOpen[tone] ? names : names.slice(0, 8)).map((name) => (
                  <li key={name}>
                    <span className="roster-icon">
                      {iconFor(name) ? <img src={iconFor(name)} alt="" loading="lazy" onError={(event) => { event.currentTarget.hidden = true }} /> : name.slice(0, 1)}
                    </span>
                    <span className="roster-name">{name}</span>
                  </li>
                ))}
              </ul>
              {names.length > 8 && (
                <button type="button" className="link small roster-more" onClick={() => setRosterOpen((open) => ({ ...open, [tone]: !open[tone] }))}>
                  {rosterOpen[tone] ? 'Show less' : `Look to see all ${names.length}`}
                </button>
              )}
            </div>
          ))}
          <p className="roster-rates">
            {rarityName(5)} {activeRules.baseFiveRate}% · soft pity {activeRules.softPityStart} · hard {activeRules.hardPity}
            {activeRules.guaranteeRate < 100 ? ` · rate-up ${activeRules.guaranteeRate}%` : ''}
          </p>
        </section>

        <section className="card stats" aria-labelledby="stats-heading">
          <div className="card-head">
            <BarChart3 size={18} aria-hidden="true" />
            <h2 id="stats-heading">This session</h2>
          </div>
          <dl className="stat-list">
            <div><dt>Pulls</dt><dd>{numberFormatter.format(totals.pulls)}</dd></div>
            <div><dt>{rarityName(5)} pulled</dt><dd>{numberFormatter.format(totals.fiveStars)}</dd></div>
            <div><dt>Featured</dt><dd>{numberFormatter.format(totals.featured)}</dd></div>
            <div><dt>Lost rate-up</dt><dd>{numberFormatter.format(totals.lostRateUps)}</dd></div>
            <div><dt>Avg pulls per {rarityName(5)}</dt><dd>{averagePullsPerFive}</dd></div>
            <div><dt>Featured rate</dt><dd>{featuredRate}</dd></div>
            <div><dt>Longest dry streak</dt><dd>{totals.longestDry}</dd></div>
          </dl>
          <div className="spent">
            {currencyAsset ? <img className="cur" src={currencyAsset} alt="" /> : <Ticket size={18} aria-hidden="true" />}
            <strong>{numberFormatter.format(totals.spent)}</strong>
            <span>{activeRules.currencyName} spent</span>
          </div>
        </section>
      </aside>
      </div>

      <footer className="foot">
        Fan-made simulator. Not affiliated with any game publisher. Banner history from{' '}
        <a href="https://bannerhistory.app" target="_blank" rel="noreferrer">bannerhistory.app</a>
        {' '}and community edits.
      </footer>

      {authOpen !== null && <AuthModal reason={authOpen || undefined} onClose={() => setAuthOpen(null)} />}
      {editorBanner && activeGame && (
        <BannerEditor
          game={activeGame}
          gameName={activePreset?.game ?? activeGame}
          banner={editorBanner === 'new' ? undefined : editorBanner}
          onClose={() => setEditorBanner(null)}
          onSaved={() => reloadGame(activeGame)}
        />
      )}
    </main>
  )
}

export default App
