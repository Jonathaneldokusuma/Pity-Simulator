import { useCallback, useEffect, useState } from 'react'
import { ArrowLeft, Check, Pencil, RotateCcw, Shield, X } from 'lucide-react'
import { AuthModal, BannerFields } from './account'
import { api, draftFrom, draftToBanner, useAuth } from './session'
import type { BannerDraft } from './session'
import type { LiveBanner } from './liveBanners'
import { forgetOverrides, versionLabel } from './liveBanners'

type Edit = {
  id: number; game: string; banner_id: string; action: 'add' | 'edit' | 'delete'; data: Partial<LiveBanner>
  note: string; status: string; review_note: string; created_at: string; reviewed_at: string | null
  username: string; user_id: number; user_banned: boolean; reviewer: string | null
}
type AdminUser = { id: number; username: string; role: string; banned: boolean; created_at: string; edits: number; approved: number }
type Override = { game: string; banner_id: string; data: Partial<LiveBanner>; deleted: boolean; updated_at: string }

const GAME_NAMES: Record<string, string> = {
  genshin: 'Genshin', hsr: 'Star Rail', zzz: 'ZZZ', wuwa: 'Wuthering Waves', arknights: 'Arknights', endfield: 'Endfield',
  nte: 'NTE', ba: 'Blue Archive', nikke: 'NIKKE', fgo: 'FGO', gf2: 'GFL2', p5x: 'P5X', czn: 'Chaos Zero Nightmare',
}

const date = (value: string | null) => (value ? new Date(value).toLocaleString() : '')

export default function AdminPanel() {
  const { user, loaded } = useAuth()
  const [tab, setTab] = useState<'queue' | 'history' | 'users' | 'overrides' | 'reports'>('queue')

  if (!loaded) return <div className="admin"><p className="admin-empty">Loading…</p></div>
  if (!user) return <AuthModal reason="Log in with your admin account." onClose={() => { location.hash = '' }} />
  if (user.role === 'member') {
    return (
      <div className="admin">
        <p className="admin-empty">This page is for admins. <a href="#">Back to the simulator</a></p>
      </div>
    )
  }

  return (
    <div className="admin">
      <header className="admin-head">
        <a className="btn ghost" href="#"><ArrowLeft size={16} aria-hidden="true" /><span>Simulator</span></a>
        <h1><Shield size={20} aria-hidden="true" /> Admin panel</h1>
        <span className="admin-who">{user.username} · {user.role}</span>
      </header>
      <nav className="admin-tabs" aria-label="Admin sections">
        {([['queue', 'Banner queue'], ['reports', 'Reports'], ['history', 'Reviewed'], ['overrides', 'Live changes'], ['users', 'Users']] as const).map(([id, label]) => (
          <button key={id} type="button" className={tab === id ? 'active' : ''} onClick={() => setTab(id)}>{label}</button>
        ))}
      </nav>
      {tab === 'queue' && <EditList view="queue" />}
      {tab === 'history' && <EditList view="history" />}
      {tab === 'overrides' && <Overrides />}
      {tab === 'reports' && <Reports />}
      {tab === 'users' && <Users isAdmin={user.role === 'admin'} selfId={user.id} />}
    </div>
  )
}

function useView<T>(view: string, key: string) {
  const [items, setItems] = useState<T[] | null>(null)
  const [error, setError] = useState('')
  const reload = useCallback(() => {
    api<Record<string, T[]>>(`/api/admin?view=${view}`)
      .then((payload) => { setItems(payload[key]); setError('') })
      .catch((caught: Error) => setError(caught.message))
  }, [view, key])
  useEffect(reload, [reload])
  return { items, error, reload }
}

function EditList({ view }: { view: 'queue' | 'history' }) {
  const { items, error, reload } = useView<Edit>(view, 'edits')
  if (error) return <p className="form-error">{error}</p>
  if (!items) return <p className="admin-empty">Loading…</p>
  if (!items.length) return <p className="admin-empty">{view === 'queue' ? 'Nothing to review. 🎉' : 'No reviewed suggestions yet.'}</p>
  return <div className="admin-list">{items.map((edit) => <EditCard key={edit.id} edit={edit} onDone={reload} />)}</div>
}

function EditCard({ edit, onDone }: { edit: Edit; onDone: () => void }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<BannerDraft>(() => draftFrom(edit.data))
  const [reviewNote, setReviewNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const pending = edit.status === 'pending'
  const art = edit.data.art || edit.data.portrait || edit.data.imageUrl

  async function act(action: string, extra: object = {}) {
    setBusy(true)
    setError('')
    try {
      await api('/api/admin', { action, ...extra })
      forgetOverrides()
      onDone()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Failed.')
      setBusy(false)
    }
  }

  return (
    <article className={`admin-card status-${edit.status}`}>
      <div className="admin-card-head">
        <span className={`tag action-${edit.action}`}>{edit.action}</span>
        <strong>{GAME_NAMES[edit.game] ?? edit.game}</strong>
        <span className="muted">by {edit.username}{edit.user_banned ? ' (banned)' : ''} · {date(edit.created_at)}</span>
        {!pending && <span className="muted">· {edit.status} by {edit.reviewer ?? '—'} {date(edit.reviewed_at)}</span>}
      </div>
      {edit.action === 'delete' ? (
        <p>Remove banner <code>{edit.banner_id}</code></p>
      ) : editing ? (
        <BannerFields draft={draft} onChange={setDraft} />
      ) : (
        <div className="admin-banner">
          {art && <img src={art} alt="" referrerPolicy="no-referrer" />}
          <dl>
            <dt>Name</dt><dd>{edit.data.name}</dd>
            <dt>Version</dt><dd>{edit.data.version ? versionLabel(edit.data.version) : ''} · phase {edit.data.phase}</dd>
            <dt>Starts</dt><dd>{edit.data.startAt}</dd>
            {edit.data.category && <><dt>Category</dt><dd>{edit.data.category}</dd></>}
            {edit.data.featured?.length ? <><dt>Featured</dt><dd>{edit.data.featured.join(', ')}</dd></> : null}
            {edit.data.fourStars?.length ? <><dt>4★</dt><dd>{edit.data.fourStars.join(', ')}</dd></> : null}
            <dt>Banner id</dt><dd><code>{edit.banner_id}</code></dd>
          </dl>
        </div>
      )}
      {edit.note && <p className="admin-note">“{edit.note}”</p>}
      {edit.review_note && <p className="admin-note">Review: {edit.review_note}</p>}
      {error && <p className="form-error">{error}</p>}
      {pending && (
        <div className="admin-actions">
          <input placeholder="Note to the contributor (optional)" value={reviewNote} onChange={(event) => setReviewNote(event.target.value)} maxLength={500} />
          {edit.action !== 'delete' && (
            <button className="btn ghost" type="button" onClick={() => setEditing(!editing)}><Pencil size={15} aria-hidden="true" /> {editing ? 'Stop editing' : 'Fix first'}</button>
          )}
          <button className="btn danger" type="button" disabled={busy} onClick={() => void act('reject', { editId: edit.id, reviewNote })}><X size={15} aria-hidden="true" /> Reject</button>
          <button className="btn primary" type="button" disabled={busy} onClick={() => void act('approve', { editId: edit.id, reviewNote, banner: editing ? draftToBanner(draft) : undefined })}><Check size={15} aria-hidden="true" /> Approve</button>
          {!edit.user_banned && (
            <button className="btn ghost" type="button" disabled={busy} onClick={() => { if (confirm(`Ban ${edit.username}? Their other pending suggestions are rejected.`)) void act('ban', { userId: edit.user_id }) }}>Ban user</button>
          )}
        </div>
      )}
    </article>
  )
}

function Overrides() {
  const { items, error, reload } = useView<Override>('overrides', 'overrides')
  if (error) return <p className="form-error">{error}</p>
  if (!items) return <p className="admin-empty">Loading…</p>
  if (!items.length) return <p className="admin-empty">No changes on the site yet. Approved suggestions and your own edits show here.</p>
  return (
    <div className="admin-table-wrap">
      <table className="admin-table">
        <thead><tr><th>Game</th><th>Banner</th><th>Change</th><th>Updated</th><th /></tr></thead>
        <tbody>
          {items.map((item) => (
            <tr key={`${item.game}/${item.banner_id}`}>
              <td>{GAME_NAMES[item.game] ?? item.game}</td>
              <td>{item.data.name ?? <code>{item.banner_id}</code>}</td>
              <td>{item.deleted ? 'Hidden' : item.banner_id.startsWith('community-') ? 'Added' : 'Edited'}</td>
              <td>{date(item.updated_at)}</td>
              <td>
                <button className="btn ghost" type="button" title="Undo: go back to the automatic data" onClick={() => {
                  if (confirm('Undo this change and go back to the automatic banner data?')) {
                    void api('/api/admin', { action: 'revert', game: item.game, bannerId: item.banner_id }).then(() => { forgetOverrides(); reload() })
                  }
                }}><RotateCcw size={15} aria-hidden="true" /> Undo</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Users({ isAdmin, selfId }: { isAdmin: boolean; selfId: number }) {
  const { items, error, reload } = useView<AdminUser>('users', 'users')
  const [query, setQuery] = useState('')
  if (error) return <p className="form-error">{error}</p>
  if (!items) return <p className="admin-empty">Loading…</p>
  const act = (body: object) => api('/api/admin', body).then(reload).catch((caught: Error) => alert(caught.message))
  const shown = items.filter((item) => item.username.toLowerCase().includes(query.toLowerCase()))
  return (
    <>
      <input className="search admin-search" type="search" placeholder="Search users" value={query} onChange={(event) => setQuery(event.target.value)} />
      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead><tr><th>User</th><th>Role</th><th>Suggestions</th><th>Joined</th><th /></tr></thead>
          <tbody>
            {shown.map((item) => (
              <tr key={item.id} className={item.banned ? 'banned' : ''}>
                <td>{item.username}{item.banned && <span className="tag soon"> banned</span>}</td>
                <td>
                  {isAdmin && item.id !== selfId && item.role !== 'admin' ? (
                    <select value={item.role} onChange={(event) => void act({ action: 'set-role', userId: item.id, role: event.target.value })}>
                      <option value="member">member</option>
                      <option value="moderator">moderator</option>
                    </select>
                  ) : item.role}
                </td>
                <td>{item.approved} approved / {item.edits}</td>
                <td>{date(item.created_at)}</td>
                <td>
                  {item.id !== selfId && (
                    <button className="btn ghost" type="button" onClick={() => void act({ action: item.banned ? 'unban' : 'ban', userId: item.id })}>
                      {item.banned ? 'Unban' : 'Ban'}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

type Report = {
  id: number; target_type: 'guide' | 'thread' | 'post'; target_id: number; reason: string; created_at: string; reporter: string
  target: { title: string; body: string; author: string; authorId: number; hidden: boolean; game?: string; threadId?: number } | null
}

function Reports() {
  const { items, error, reload } = useView<Report>('reports', 'reports')
  if (error) return <p className="form-error">{error}</p>
  if (!items) return <p className="admin-empty">Loading…</p>
  if (!items.length) return <p className="admin-empty">No open reports.</p>
  const act = (body: object) => api('/api/admin', body).then(reload).catch((caught: Error) => alert(caught.message))
  return (
    <div className="admin-list">
      {items.map((report) => {
        const link = report.target_type === 'guide' ? `#guide/${report.target_id}`
          : report.target_type === 'thread' ? `#thread/${report.target_id}` : `#thread/${report.target?.threadId ?? ''}`
        return (
          <article key={report.id} className="admin-card">
            <div className="admin-card-head">
              <span className="tag action-delete">{report.target_type}</span>
              <strong>{report.target?.title ?? '(already deleted)'}</strong>
              <span className="muted">by {report.target?.author ?? '—'} · reported by {report.reporter} · {date(report.created_at)}</span>
            </div>
            <p className="admin-note">Reason: “{report.reason}”</p>
            {report.target && <p className="plain admin-excerpt">{report.target.body}</p>}
            <div className="admin-actions">
              {report.target && <a className="btn ghost" href={link}>Open</a>}
              <button className="btn ghost" type="button" onClick={() => void act({ action: 'resolve-report', reportId: report.id })}>Dismiss</button>
              {report.target && !report.target.hidden && (
                <button className="btn danger" type="button" onClick={() => void act({ action: 'hide', type: report.target_type, id: report.target_id })}>Hide it</button>
              )}
              {report.target && (
                <button className="btn danger" type="button" onClick={() => {
                  if (confirm(`Ban ${report.target?.author}?`)) void act({ action: 'ban', userId: report.target?.authorId }).then(() => act({ action: 'hide', type: report.target_type, id: report.target_id }))
                }}>Ban author</button>
              )}
            </div>
          </article>
        )
      })}
    </div>
  )
}
