import { useCallback, useEffect, useState } from 'react'
import type { CSSProperties, FormEvent, ReactNode } from 'react'
import {
  ArrowBigDown, ArrowBigUp, ArrowLeft, ExternalLink, Flag, Lock, MessageSquare, Pencil, Pin, Plus, Search, Star, Trash2, EyeOff, Eye,
} from 'lucide-react'
import { AccountButton, AuthModal, Modal } from './account'
import { api, useAuth } from './session'
import SiteNav from './SiteNav'
import PityLogo from './PityLogo'
import { GAMES, gameById } from './games'
import { useCatalog } from './catalog'
import type { CatalogEntry } from './catalog'
import { EntryIcon, Picker } from './Picker'
import RichText from './RichText'
import Composer from './Composer'
import type { GameInfo, Route } from './games'
import type { LiveGame } from './liveBanners'

/* ---------- helpers ---------- */

const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })
function ago(value: string) {
  const seconds = Math.min(0, (Date.parse(value) - Date.now()) / 1000)
  if (seconds > -45) return 'just now'
  const steps: [number, Intl.RelativeTimeFormatUnit][] = [[60, 'second'], [60, 'minute'], [24, 'hour'], [30, 'day'], [12, 'month'], [Infinity, 'year']]
  let amount = seconds
  for (const [size, unit] of steps) {
    if (Math.abs(amount) < size) return relative.format(Math.round(amount), unit)
    amount /= size
  }
  return ''
}

function useLoad<T>(url: string | null) {
  // Results are tagged with their URL so a new URL never shows the old page's data.
  const [state, setState] = useState<{ url: string; data: T | null; error: string } | null>(null)
  const reload = useCallback(() => {
    if (!url) return
    api<T>(url)
      .then((payload) => setState({ url, data: payload, error: '' }))
      .catch((caught: Error) => setState({ url, data: null, error: caught.message }))
  }, [url])
  useEffect(reload, [reload])
  const current = state?.url === url ? state : null
  return { data: current?.data ?? null, error: current?.error ?? '', reload }
}

/** Opens the login box when a signed-out visitor tries to post. */
function useNeedLogin() {
  const { user } = useAuth()
  const [reason, setReason] = useState<string | null>(null)
  const need = (why: string, then: () => void) => (user ? then() : setReason(why))
  const modal = reason !== null ? <AuthModal reason={reason} onClose={() => setReason(null)} /> : null
  return { user, need, modal }
}

function remember(game: string) {
  try { localStorage.setItem('pity-community-game', game) } catch { /* private mode */ }
}

/* ---------- page shell ---------- */

export default function Community({ route }: { route: Route }) {
  const [loginOpen, setLoginOpen] = useState(false)
  const section = route.page === 'guide' ? 'builds' : route.page === 'thread' ? 'forum' : route.page
  const game = 'game' in route ? gameById(route.game) : undefined
  useEffect(() => { window.scrollTo(0, 0) }, [route])

  return (
    <main className="community" style={{ '--glow': game?.accent ?? '#8ab4ff' } as CSSProperties}>
      <header className="topbar">
        <a className="logo" href="#" aria-label="Gacha Hub home">
          <PityLogo />
          <span className="wordmark">gacha<b>hub</b></span>
        </a>
        <SiteNav active={section as 'builds' | 'teams' | 'forum'} />
        <div className="top-actions"><AccountButton onLogin={() => setLoginOpen(true)} /></div>
      </header>
      {loginOpen && <AuthModal onClose={() => setLoginOpen(false)} />}

      {(route.page === 'builds' || route.page === 'teams') && <GuideList key={`${route.page}-${route.game}`} kind={route.page === 'builds' ? 'build' : 'team'} game={route.game} />}
      {route.page === 'guide' && <GuideView key={route.id} id={route.id} />}
      {route.page === 'forum' && <ForumBoard key={route.board} board={route.board} />}
      {route.page === 'thread' && <ThreadView key={route.id} id={route.id} />}

      <footer className="foot">Builds, teams and posts are written by players. Report anything wrong or rude with the flag button.</footer>
    </main>
  )
}

function GameStrip({ active, hrefFor, extra }: { active: string; hrefFor: (id: string) => string; extra?: ReactNode }) {
  return (
    <nav className="game-strip" aria-label="Choose a game">
      {extra}
      {GAMES.map((game) => (
        <a key={game.id} href={hrefFor(game.id)} className={active === game.id ? 'active' : ''} style={{ '--tab': game.accent } as CSSProperties} onClick={() => remember(game.id)}>
          {game.short}
        </a>
      ))}
    </nav>
  )
}

/* ---------- builds & teams ---------- */

type Member = { name: string; role: string }
type Guide = {
  id: number; kind: 'build' | 'team'; game: LiveGame; title: string; character: string; members: Member[]
  data: { role?: string; weapons?: string[]; sets?: string[]; mainStats?: string; substats?: string; skills?: string; alternatives?: string }
  body: string; score: number; featured: boolean; hidden?: boolean; created_at: string; updated_at: string
  username: string; user_id?: number; my_vote?: number | null
}

function GuideList({ kind, game }: { kind: 'build' | 'team'; game: LiveGame }) {
  const info = gameById(game) as GameInfo
  const [query, setQuery] = useState('')
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<'top' | 'new'>('top')
  const [page, setPage] = useState(0)
  const { data, error, reload } = useLoad<{ guides: Guide[]; more: boolean }>(
    `/api/guides?kind=${kind}&game=${game}&sort=${sort}&page=${page}&q=${encodeURIComponent(search)}`)
  const { need, modal } = useNeedLogin()
  const [writing, setWriting] = useState(false)

  const label = kind === 'build' ? 'Builds' : 'Team comps'
  return (
    <section className="cpage">
      <GameStrip active={game} hrefFor={(id) => `#${kind === 'build' ? 'builds' : 'teams'}/${id}`} />
      <div className="cpage-head">
        <div>
          <h1>{info.short} {label}</h1>
          <p className="cpage-sub">
            {kind === 'build'
              ? `${info.weapon}, ${info.sets.toLowerCase()}, stats and skill priority for each ${info.unit.toLowerCase()}, shared by players.`
              : `Team line-ups for ${info.name}, with roles, rotations and swaps, shared by players.`}
          </p>
        </div>
        <button className="btn primary" type="button" onClick={() => need(`Log in to share a ${kind === 'build' ? 'build' : 'team'}.`, () => setWriting(true))}>
          <Plus size={16} aria-hidden="true" /> {kind === 'build' ? 'Write a build' : 'Share a team'}
        </button>
      </div>
      <form className="ctools" onSubmit={(event) => { event.preventDefault(); setSearch(query); setPage(0) }}>
        <label className="csearch">
          <Search size={16} aria-hidden="true" />
          <input type="search" placeholder={kind === 'build' ? `Search ${info.unit.toLowerCase()}s` : 'Search by member or title'} value={query} onChange={(event) => setQuery(event.target.value)} onBlur={() => { if (query !== search) { setSearch(query); setPage(0) } }} aria-label="Search" />
        </label>
        <div className="seg" role="group" aria-label="Sort">
          <button type="button" className={sort === 'top' ? 'active' : ''} onClick={() => { setSort('top'); setPage(0) }}>Top</button>
          <button type="button" className={sort === 'new' ? 'active' : ''} onClick={() => { setSort('new'); setPage(0) }}>New</button>
        </div>
      </form>

      {error && <p className="form-error">{error}</p>}
      {!data && !error && <p className="cempty">Loading…</p>}
      {data && data.guides.length === 0 && (
        <p className="cempty">{search ? `Nothing matches “${search}”.` : `No ${label.toLowerCase()} for ${info.short} yet. Be the first to share one.`}</p>
      )}
      {data && data.guides.length > 0 && (
        <div className={kind === 'build' ? 'guide-grid' : 'team-list'}>
          {data.guides.map((guide) => <GuideCard key={guide.id} guide={guide} />)}
        </div>
      )}
      {data && (page > 0 || data.more) && (
        <div className="pager">
          <button className="btn ghost" type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
          <button className="btn ghost" type="button" disabled={!data.more} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      )}
      {writing && <GuideEditor kind={kind} game={game} onClose={() => setWriting(false)} onSaved={(id) => { setWriting(false); reload(); location.hash = `#guide/${id}` }} />}
      {modal}
    </section>
  )
}

function GuideCard({ guide }: { guide: Guide }) {
  const catalog = useCatalog(guide.game)
  return (
    <a className={`guide-card ${guide.featured ? 'featured' : ''} kind-${guide.kind}`} href={`#guide/${guide.id}`}>
      <div className="guide-card-top">
        {guide.featured && <span className="tag feat"><Star size={11} aria-hidden="true" /> Featured</span>}
        <span className="score" aria-label={`Score ${guide.score}`}>▲ {guide.score}</span>
      </div>
      {guide.kind === 'build' ? (
        <div className="build-card-body">
          <EntryIcon list={catalog.units} name={guide.character} className="lg" />
          <div>
            <strong className="guide-unit">{guide.character}</strong>
            <span className="guide-title">{guide.title}</span>
          </div>
        </div>
      ) : (
        <>
          <span className="guide-title strong">{guide.title}</span>
          <div className="team-faces">
            {guide.members.map((member, index) => (
              <span key={index} className="face" title={member.role ? `${member.name} · ${member.role}` : member.name}>
                <EntryIcon list={catalog.units} name={member.name} />
                <small>{member.name}</small>
              </span>
            ))}
          </div>
        </>
      )}
      <span className="guide-meta">by {guide.username} · {ago(guide.created_at)}</span>
    </a>
  )
}

/** Opens a web search limited to Game8 for this unit's guide. */
function game8Link(gameName: string, subject: string, kind: 'build' | 'team') {
  const query = `site:game8.co ${gameName} ${subject} ${kind === 'build' ? 'build' : 'best team'}`
  return `https://www.google.com/search?q=${encodeURIComponent(query)}`
}

function GuideView({ id }: { id: number }) {
  const { data, error, reload } = useLoad<{ guide: Guide }>(`/api/guides?id=${id}`)
  const { user, need, modal } = useNeedLogin()
  const [editing, setEditing] = useState(false)
  const [reporting, setReporting] = useState(false)
  const [score, setScore] = useState<{ score: number; mine: number } | null>(null)
  const catalog = useCatalog(data?.guide.game ?? '')

  if (error) return <section className="cpage"><BackLink href="#builds" label="Builds" /><p className="form-error">{error}</p></section>
  if (!data) return <section className="cpage"><p className="cempty">Loading…</p></section>
  const guide = data.guide
  const info = gameById(guide.game) as GameInfo
  const staff = user && user.role !== 'member'
  const mine = user && user.id === guide.user_id
  const current = score ?? { score: guide.score, mine: guide.my_vote ?? 0 }
  const listHref = `#${guide.kind === 'build' ? 'builds' : 'teams'}/${guide.game}`
  const subject = guide.kind === 'build' ? guide.character : guide.members[guide.members.length - 1]?.name ?? guide.title

  const vote = (value: number) => need('Log in to vote.', () => {
    const next = current.mine === value ? 0 : value
    void api<{ score: number; myVote: number }>('/api/guides', { action: 'vote', id: guide.id, value: next })
      .then((result) => setScore({ score: result.score, mine: result.myVote }))
  })
  const staffAction = (body: object) => api('/api/admin', body).then(reload).catch((caught: Error) => alert(caught.message))

  return (
    <article className="cpage guide-view" style={{ '--glow': info.accent } as CSSProperties}>
      <BackLink href={listHref} label={`${info.short} ${guide.kind === 'build' ? 'builds' : 'teams'}`} />
      <div className="guide-head">
        <div className="votes" aria-label="Vote">
          <button type="button" className={current.mine === 1 ? 'on' : ''} onClick={() => vote(1)} aria-label="Upvote"><ArrowBigUp size={24} /></button>
          <strong>{current.score}</strong>
          <button type="button" className={current.mine === -1 ? 'on down' : ''} onClick={() => vote(-1)} aria-label="Downvote"><ArrowBigDown size={24} /></button>
        </div>
        {guide.kind === 'build' && <EntryIcon list={catalog.units} name={guide.character} className="hero" />}
        <div>
          <p className="eyebrow">{info.name} · {guide.kind === 'build' ? `${info.unit} build` : 'Team comp'}{guide.featured ? ' · Featured' : ''}{guide.hidden ? ' · Hidden' : ''}</p>
          <h1>{guide.kind === 'build' ? guide.character : guide.title}</h1>
          {guide.kind === 'build' && <p className="guide-subtitle">{guide.title}{guide.data.role ? ` · ${guide.data.role}` : ''}</p>}
          <p className="guide-meta">by {guide.username} · {ago(guide.created_at)}{guide.updated_at !== guide.created_at ? ` · edited ${ago(guide.updated_at)}` : ''}</p>
        </div>
      </div>

      {guide.kind === 'build' ? (
        <div className="build-sheet">
          <ItemBlock title={info.weapon} items={guide.data.weapons} list={catalog.weapons} />
          <ItemBlock title={info.sets} items={guide.data.sets} list={catalog.sets} />
          <InfoBlock title="Main stats" text={guide.data.mainStats} />
          <InfoBlock title="Substats" text={guide.data.substats} />
          <InfoBlock title="Skill priority" text={guide.data.skills} />
        </div>
      ) : (
        <>
          <div className="team-row">
            {guide.members.map((member, index) => (
              <div key={index} className="team-slot">
                <EntryIcon list={catalog.units} name={member.name} className="portrait" />
                <div className="team-slot-text">
                  <span className="slot-no">{index + 1}</span>
                  <strong>{member.name}</strong>
                  {member.role && <small>{member.role}</small>}
                </div>
              </div>
            ))}
          </div>
          {guide.data.alternatives && <InfoBlock title="Swaps and alternatives" text={guide.data.alternatives} />}
        </>
      )}
      {guide.body && (
        <section className="guide-notes">
          <h2>{guide.kind === 'build' ? 'Notes' : 'How to play it'}</h2>
          <RichText text={guide.body} />
        </section>
      )}

      <div className="row-actions">
        <a className="btn ghost" href={game8Link(info.name, subject, guide.kind)} target="_blank" rel="noopener noreferrer"><ExternalLink size={15} aria-hidden="true" /> Game8 guide</a>
        {(mine || staff) && <button className="btn ghost" type="button" onClick={() => setEditing(true)}><Pencil size={15} aria-hidden="true" /> Edit</button>}
        {(mine || staff) && (
          <button className="btn danger" type="button" onClick={() => {
            if (confirm('Delete this for good?')) void api('/api/guides', { action: 'delete', id: guide.id }).then(() => { location.hash = listHref })
          }}><Trash2 size={15} aria-hidden="true" /> Delete</button>
        )}
        {staff && <button className="btn ghost" type="button" onClick={() => void staffAction({ action: 'feature', id: guide.id, value: !guide.featured })}><Star size={15} aria-hidden="true" /> {guide.featured ? 'Unfeature' : 'Feature'}</button>}
        {staff && <button className="btn ghost" type="button" onClick={() => void staffAction({ action: guide.hidden ? 'unhide' : 'hide', type: 'guide', id: guide.id })}>{guide.hidden ? <Eye size={15} aria-hidden="true" /> : <EyeOff size={15} aria-hidden="true" />} {guide.hidden ? 'Unhide' : 'Hide'}</button>}
        {!mine && <button className="btn ghost" type="button" onClick={() => need('Log in to report.', () => setReporting(true))}><Flag size={15} aria-hidden="true" /> Report</button>}
      </div>

      {editing && <GuideEditor kind={guide.kind} game={guide.game} guide={guide} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); setScore(null); reload() }} />}
      {reporting && <ReportModal type="guide" id={guide.id} onClose={() => setReporting(false)} />}
      {modal}
    </article>
  )
}

function ItemBlock({ title, items, list }: { title: string; items?: string[]; list: CatalogEntry[] }) {
  if (!items?.length) return null
  return (
    <section className="info-block">
      <h2>{title}</h2>
      <ol className="item-list">
        {items.map((item, index) => (
          <li key={index}>
            <span className="rank">{index + 1}</span>
            <EntryIcon list={list} name={item} />
            <span>{item}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}

function InfoBlock({ title, text }: { title: string; text?: string }) {
  if (!text) return null
  return (
    <section className="info-block">
      <h2>{title}</h2>
      <p className="plain">{text}</p>
    </section>
  )
}

function BackLink({ href, label }: { href: string; label: string }) {
  return <a className="back-link" href={href}><ArrowLeft size={16} aria-hidden="true" /> {label}</a>
}

function GuideEditor({ kind, game, guide, onClose, onSaved }: { kind: 'build' | 'team'; game: LiveGame; guide?: Guide; onClose: () => void; onSaved: (id: number) => void }) {
  const info = gameById(game) as GameInfo
  const catalog = useCatalog(game)
  const [title, setTitle] = useState(guide?.title ?? '')
  const [character, setCharacter] = useState<string[]>(guide?.character ? [guide.character] : [])
  const [role, setRole] = useState(guide?.data.role ?? '')
  const [weapons, setWeapons] = useState<string[]>(guide?.data.weapons ?? [])
  const [sets, setSets] = useState<string[]>(guide?.data.sets ?? [])
  const [mainStats, setMainStats] = useState(guide?.data.mainStats ?? '')
  const [substats, setSubstats] = useState(guide?.data.substats ?? '')
  const [skills, setSkills] = useState(guide?.data.skills ?? '')
  const [members, setMembers] = useState<Member[]>(guide?.members.length ? guide.members : [{ name: '', role: '' }, { name: '', role: '' }, { name: '', role: '' }, { name: '', role: '' }])
  const [slot, setSlot] = useState<number | null>(null)
  const [alternatives, setAlternatives] = useState(guide?.data.alternatives ?? '')
  const [body, setBody] = useState(guide?.body ?? '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (kind === 'build' && !character[0]) {
      setError(`Pick a ${info.unit.toLowerCase()}.`)
      return
    }
    setBusy(true)
    setError('')
    try {
      const payload = kind === 'build'
        ? { title, character: character[0], body, data: { role, weapons, sets, mainStats, substats, skills } }
        : { title, body, members: members.filter((member) => member.name.trim()), data: { alternatives } }
      const result = await api<{ id: number }>('/api/guides', guide ? { action: 'update', id: guide.id, ...payload } : { action: 'create', kind, game, ...payload })
      onSaved(result.id)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not save.')
      setBusy(false)
    }
  }

  const setMember = (index: number, patch: Partial<Member>) => setMembers(members.map((member, at) => (at === index ? { ...member, ...patch } : member)))

  return (
    <Modal title={`${guide ? 'Edit' : kind === 'build' ? 'Write a' : 'Share a'} ${info.short} ${kind === 'build' ? 'build' : 'team'}`} onClose={onClose} wide>
      <form className="form" onSubmit={submit}>
        {kind === 'build' ? (
          <>
            <Picker label={info.unit} list={catalog.units} value={character} onChange={setCharacter} />
            <div className="banner-fields">
              <label>Title<input value={title} onChange={(event) => setTitle(event.target.value)} required minLength={3} maxLength={100} placeholder="e.g. Hypercarry crit build" /></label>
              <label>Role<input value={role} onChange={(event) => setRole(event.target.value)} maxLength={40} placeholder="Main DPS, Support, Healer…" /></label>
            </div>
            <Picker label={info.weapon} list={catalog.weapons} value={weapons} onChange={setWeapons} max={8} />
            <Picker label={info.sets} list={catalog.sets} value={sets} onChange={setSets} max={8} />
            <div className="banner-fields">
              <label>Main stats<input value={mainStats} onChange={(event) => setMainStats(event.target.value)} maxLength={300} placeholder="Body: Crit DMG · Feet: SPD…" /></label>
              <label>Substats<input value={substats} onChange={(event) => setSubstats(event.target.value)} maxLength={300} placeholder="Crit Rate = Crit DMG > ATK%" /></label>
              <label className="span-2">Skill priority<input value={skills} onChange={(event) => setSkills(event.target.value)} maxLength={300} placeholder="Ultimate > Skill > Talent > Basic" /></label>
            </div>
          </>
        ) : (
          <>
            <label>Team name<input value={title} onChange={(event) => setTitle(event.target.value)} required minLength={3} maxLength={100} placeholder="e.g. Mono Quantum hypercarry" /></label>
            <div className="slot-editor">
              {members.map((member, index) => (
                <div key={index} className={`slot-card ${slot === index ? 'active' : ''}`}>
                  <button type="button" className="slot-face" onClick={() => setSlot(slot === index ? null : index)} aria-label={member.name ? `Change member ${index + 1}: ${member.name}` : `Pick member ${index + 1}`}>
                    {member.name ? <EntryIcon list={catalog.units} name={member.name} className="portrait" /> : <Plus size={22} aria-hidden="true" />}
                    <span>{member.name || `Member ${index + 1}`}</span>
                  </button>
                  <input aria-label={`Member ${index + 1} role`} placeholder="Role" value={member.role} onChange={(event) => setMember(index, { role: event.target.value })} maxLength={40} />
                  {members.length > 2 && <button className="mini remove" type="button" aria-label={`Remove member ${index + 1}`} onClick={() => { setMembers(members.filter((_, at) => at !== index)); setSlot(null) }}><Trash2 size={14} /></button>}
                </div>
              ))}
              {members.length < 6 && (
                <button type="button" className="slot-card add" onClick={() => { setMembers([...members, { name: '', role: '' }]); setSlot(members.length) }}><Plus size={20} aria-hidden="true" /> Add</button>
              )}
            </div>
            {slot !== null && members[slot] && (
              <Picker
                key={slot}
                label={`Member ${slot + 1}`}
                list={catalog.units}
                value={members[slot].name ? [members[slot].name] : []}
                onChange={(value) => { setMember(slot, { name: value[0] ?? '' }); if (value[0]) setSlot(null) }}
              />
            )}
            <label>Swaps and alternatives<input value={alternatives} onChange={(event) => setAlternatives(event.target.value)} maxLength={600} placeholder="No Sparkle? Use Tingyun." /></label>
          </>
        )}
        <Composer label={kind === 'build' ? 'Notes' : 'Rotation and how to play it'} value={body} onChange={setBody} maxLength={8000} />
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="form-actions"><button className="btn primary" type="submit" disabled={busy}>{busy ? 'Saving…' : guide ? 'Save changes' : 'Publish'}</button></div>
      </form>
    </Modal>
  )
}

function ReportModal({ type, id, onClose }: { type: 'guide' | 'thread' | 'post'; id: number; onClose: () => void }) {
  const [reason, setReason] = useState('')
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')
  const send = async (event: FormEvent) => {
    event.preventDefault()
    try {
      await (type === 'guide' ? api('/api/guides', { action: 'report', id, reason }) : api('/api/forum', { action: 'report', type, id, reason }))
      setDone(true)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not send.')
    }
  }
  return (
    <Modal title="Report" onClose={onClose}>
      {done ? (
        <><p className="modal-note">Thanks. An admin will take a look.</p><button className="btn primary" type="button" onClick={onClose}>Close</button></>
      ) : (
        <form className="form" onSubmit={send}>
          <label>What is wrong?<textarea rows={3} value={reason} onChange={(event) => setReason(event.target.value)} required minLength={3} maxLength={300} placeholder="Spam, wrong info, rude…" /></label>
          {error && <p className="form-error">{error}</p>}
          <button className="btn primary" type="submit">Send report</button>
        </form>
      )}
    </Modal>
  )
}

/* ---------- forum ---------- */

type Thread = {
  id: number; game: string; title: string; body?: string; reply_count: number; pinned: boolean; locked: boolean; hidden?: boolean
  created_at: string; last_post_at: string; username: string; user_id?: number
}
type Post = { id: number; user_id: number; body: string; hidden: boolean; created_at: string; edited_at: string | null; username: string }

const boardName = (board: string) => (board === 'general' ? 'General' : gameById(board)?.short ?? board)

function ForumBoard({ board }: { board: string }) {
  const [page, setPage] = useState(0)
  const [query, setQuery] = useState('')
  const [search, setSearch] = useState('')
  const { data, error } = useLoad<{ threads: Thread[]; more: boolean }>(`/api/forum?game=${board}&page=${page}&q=${encodeURIComponent(search)}`)
  const { need, modal } = useNeedLogin()
  const [writing, setWriting] = useState(false)
  const accent = gameById(board)?.accent

  return (
    <section className="cpage" style={accent ? { '--glow': accent } as CSSProperties : undefined}>
      <GameStrip active={board} hrefFor={(id) => `#forum/${id}`} extra={<a href="#forum/general" className={board === 'general' ? 'active' : ''}>General</a>} />
      <div className="cpage-head">
        <div>
          <h1>{boardName(board)} forum</h1>
          <p className="cpage-sub">{board === 'general' ? 'Pulls, luck, salt and everything else.' : `Talk about ${gameById(board)?.name}: banners, pulls, builds and help.`}</p>
        </div>
        <button className="btn primary" type="button" onClick={() => need('Log in to start a thread.', () => setWriting(true))}><Plus size={16} aria-hidden="true" /> New thread</button>
      </div>
      <form className="ctools" onSubmit={(event) => { event.preventDefault(); setSearch(query); setPage(0) }}>
        <label className="csearch"><Search size={16} aria-hidden="true" /><input type="search" placeholder="Search threads" value={query} onChange={(event) => setQuery(event.target.value)} onBlur={() => { if (query !== search) { setSearch(query); setPage(0) } }} aria-label="Search threads" /></label>
      </form>
      {error && <p className="form-error">{error}</p>}
      {!data && !error && <p className="cempty">Loading…</p>}
      {data && data.threads.length === 0 && <p className="cempty">{search ? `Nothing matches “${search}”.` : 'No threads yet. Start the first one.'}</p>}
      {data && data.threads.length > 0 && (
        <ul className="thread-list">
          {data.threads.map((thread) => (
            <li key={thread.id}>
              <a href={`#thread/${thread.id}`} className="thread-row">
                <span className="thread-title">
                  {thread.pinned && <Pin size={14} aria-label="Pinned" />}
                  {thread.locked && <Lock size={14} aria-label="Locked" />}
                  {thread.title}
                </span>
                <span className="thread-meta">by {thread.username} · {ago(thread.created_at)}</span>
                <span className="thread-count"><MessageSquare size={14} aria-hidden="true" /> {thread.reply_count}</span>
                <span className="thread-last">{ago(thread.last_post_at)}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
      {data && (page > 0 || data.more) && (
        <div className="pager">
          <button className="btn ghost" type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
          <button className="btn ghost" type="button" disabled={!data.more} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      )}
      {writing && <NewThread board={board} onClose={() => setWriting(false)} />}
      {modal}
    </section>
  )
}

function NewThread({ board, onClose }: { board: string; onClose: () => void }) {
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    try {
      const result = await api<{ id: number }>('/api/forum', { action: 'thread', game: board, title, body })
      location.hash = `#thread/${result.id}`
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not post.')
      setBusy(false)
    }
  }
  return (
    <Modal title={`New thread in ${boardName(board)}`} onClose={onClose} wide>
      <form className="form" onSubmit={submit}>
        <label>Title<input value={title} onChange={(event) => setTitle(event.target.value)} required minLength={3} maxLength={120} autoFocus /></label>
        <Composer label="Post" value={body} onChange={setBody} rows={8} required />
        {error && <p className="form-error">{error}</p>}
        <div className="form-actions"><button className="btn primary" type="submit" disabled={busy}>{busy ? 'Posting…' : 'Post thread'}</button></div>
      </form>
    </Modal>
  )
}

function ThreadView({ id }: { id: number }) {
  const [page, setPage] = useState(0)
  const { data, error, reload } = useLoad<{ thread: Thread; posts: Post[]; more: boolean }>(`/api/forum?thread=${id}&page=${page}`)
  const { user, need, modal } = useNeedLogin()
  const [reply, setReply] = useState('')
  const [busy, setBusy] = useState(false)
  const [replyError, setReplyError] = useState('')
  const [reporting, setReporting] = useState<{ type: 'thread' | 'post'; id: number } | null>(null)
  const [editingPost, setEditingPost] = useState<{ id: number; body: string } | null>(null)

  if (error) return <section className="cpage"><BackLink href="#forum" label="Forum" /><p className="form-error">{error}</p></section>
  if (!data) return <section className="cpage"><p className="cempty">Loading…</p></section>
  const { thread, posts } = data
  const staff = Boolean(user && user.role !== 'member')
  const accent = gameById(thread.game)?.accent
  const staffAction = (body: object) => api('/api/admin', body).then(reload).catch((caught: Error) => alert(caught.message))

  const sendReply = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setReplyError('')
    try {
      await api('/api/forum', { action: 'reply', threadId: thread.id, body: reply })
      setReply('')
      reload()
    } catch (caught) {
      setReplyError(caught instanceof Error ? caught.message : 'Could not post.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <article className="cpage thread" style={accent ? { '--glow': accent } as CSSProperties : undefined}>
      <BackLink href={`#forum/${thread.game}`} label={`${boardName(thread.game)} forum`} />
      <header className="thread-head">
        <h1>{thread.pinned && <Pin size={18} aria-label="Pinned" />} {thread.locked && <Lock size={18} aria-label="Locked" />} {thread.title}</h1>
        {thread.hidden && <span className="tag soon">Hidden</span>}
      </header>
      <div className="post first">
        <div className="post-head"><strong>{thread.username}</strong><span>{ago(thread.created_at)}</span></div>
        <RichText text={thread.body ?? ''} />
        <div className="post-actions">
          {user?.id !== thread.user_id && <button className="link small" type="button" onClick={() => need('Log in to report.', () => setReporting({ type: 'thread', id: thread.id }))}><Flag size={13} aria-hidden="true" /> Report</button>}
          {(user?.id === thread.user_id || staff) && (
            <button className="link small" type="button" onClick={() => { if (confirm('Delete this whole thread?')) void api('/api/forum', { action: 'delete-thread', threadId: thread.id }).then(() => { location.hash = `#forum/${thread.game}` }) }}><Trash2 size={13} aria-hidden="true" /> Delete thread</button>
          )}
          {staff && (
            <>
              <button className="link small" type="button" onClick={() => void staffAction({ action: 'pin', id: thread.id, value: !thread.pinned })}><Pin size={13} aria-hidden="true" /> {thread.pinned ? 'Unpin' : 'Pin'}</button>
              <button className="link small" type="button" onClick={() => void staffAction({ action: 'lock', id: thread.id, value: !thread.locked })}><Lock size={13} aria-hidden="true" /> {thread.locked ? 'Unlock' : 'Lock'}</button>
              <button className="link small" type="button" onClick={() => void staffAction({ action: thread.hidden ? 'unhide' : 'hide', type: 'thread', id: thread.id })}>{thread.hidden ? 'Unhide' : 'Hide'}</button>
            </>
          )}
        </div>
      </div>

      {posts.map((post) => (
        <div key={post.id} className={`post ${post.hidden ? 'is-hidden' : ''}`}>
          <div className="post-head"><strong>{post.username}</strong><span>{ago(post.created_at)}{post.edited_at ? ' · edited' : ''}</span></div>
          {editingPost?.id === post.id ? (
            <form className="form" onSubmit={(event) => {
              event.preventDefault()
              void api('/api/forum', { action: 'edit-post', postId: post.id, body: editingPost.body }).then(() => { setEditingPost(null); reload() }).catch((caught: Error) => alert(caught.message))
            }}>
              <Composer label="Edit reply" value={editingPost.body} onChange={(value) => setEditingPost({ id: post.id, body: value })} rows={4} />
              <div className="form-actions"><button className="btn ghost" type="button" onClick={() => setEditingPost(null)}>Cancel</button><button className="btn primary" type="submit">Save</button></div>
            </form>
          ) : <RichText text={post.body} />}
          <div className="post-actions">
            {user?.id === post.user_id && <button className="link small" type="button" onClick={() => setEditingPost({ id: post.id, body: post.body })}><Pencil size={13} aria-hidden="true" /> Edit</button>}
            {(user?.id === post.user_id || staff) && <button className="link small" type="button" onClick={() => { if (confirm('Delete this reply?')) void api('/api/forum', { action: 'delete-post', postId: post.id }).then(reload) }}><Trash2 size={13} aria-hidden="true" /> Delete</button>}
            {staff && <button className="link small" type="button" onClick={() => void staffAction({ action: post.hidden ? 'unhide' : 'hide', type: 'post', id: post.id })}>{post.hidden ? 'Unhide' : 'Hide'}</button>}
            {user?.id !== post.user_id && <button className="link small" type="button" onClick={() => need('Log in to report.', () => setReporting({ type: 'post', id: post.id }))}><Flag size={13} aria-hidden="true" /> Report</button>}
          </div>
        </div>
      ))}
      {(page > 0 || data.more) && (
        <div className="pager">
          <button className="btn ghost" type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
          <button className="btn ghost" type="button" disabled={!data.more} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      )}

      {thread.locked && !staff ? (
        <p className="cempty"><Lock size={14} aria-hidden="true" /> This thread is locked.</p>
      ) : user ? (
        <form className="form reply-box" onSubmit={sendReply}>
          <Composer label="Reply" value={reply} onChange={setReply} rows={4} required />
          {replyError && <p className="form-error">{replyError}</p>}
          <div className="form-actions"><button className="btn primary" type="submit" disabled={busy}>{busy ? 'Posting…' : 'Post reply'}</button></div>
        </form>
      ) : (
        <button className="btn ghost reply-login" type="button" onClick={() => need('Log in to reply.', () => undefined)}>Log in to reply</button>
      )}
      {reporting && <ReportModal type={reporting.type} id={reporting.id} onClose={() => setReporting(null)} />}
      {modal}
    </article>
  )
}
