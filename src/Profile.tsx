import { useCallback, useEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import { Camera, Gamepad2, Pencil, Shield, Star, Trash2, UserRound } from 'lucide-react'
import { GAMES, gameById } from './games'
import type { LiveGame } from './liveBanners'
import { useCatalog } from './catalog'
import { Picker, EntryIcon } from './Picker'
import { api, refreshUser, useAuth } from './session'
import { uploadImage } from './upload'

type Main = { game: string; name: string; image: string }
type ProfileData = {
  username: string; role: 'member' | 'moderator' | 'admin'; banned: boolean; joined: string
  displayName: string; avatar: string; cover: string; bio: string; accent: string
  games: string[]; mains: Main[]; uids: Record<string, string>; status: string; mine: boolean
}
type Payload = {
  profile: ProfileData
  stats: { builds: number; teams: number; likes: number; threads: number; posts: number }
  guides: { id: number; kind: string; game: string; title: string; character: string; score: number; created_at: string }[]
  threads: { id: number; game: string; title: string; reply_count: number; created_at: string }[]
}

const ACCENTS = ['#3b82f6', '#8b5cf6', '#ec4899', '#ef4444', '#f97316', '#f2c94c', '#22c55e', '#06b6d4', '#94a3b8']
const date = (value: string) => new Date(value).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })

export default function ProfilePage({ name }: { name: string }) {
  const [data, setData] = useState<{ name: string; payload: Payload | null; error: string } | null>(null)
  const [editing, setEditing] = useState(false)
  const load = useCallback(() => {
    api<Payload>(`/api/profile?u=${encodeURIComponent(name)}`)
      .then((payload) => setData({ name, payload, error: '' }))
      .catch((caught: Error) => setData({ name, payload: null, error: caught.message }))
  }, [name])
  useEffect(load, [load])

  const current = data?.name === name ? data : null
  if (!current) return <p className="loading">Loading profile…</p>
  if (!current.payload) return <p className="form-error">{current.error}</p>
  const { profile, stats, guides, threads } = current.payload
  const accent = profile.accent || '#3b82f6'

  if (editing) return <ProfileEditor profile={profile} onDone={(saved) => { setEditing(false); if (saved) { load(); void refreshUser() } }} />

  return (
    <article className="profile" style={{ '--profile-accent': accent } as CSSProperties}>
      <header className="profile-hero">
        <div className="profile-cover" style={profile.cover ? { backgroundImage: `url("${profile.cover.replace(/"/g, '%22')}")` } : undefined} />
        <div className="profile-head">
          <div className="profile-avatar">
            {profile.avatar ? <img src={profile.avatar} alt="" /> : <UserRound size={42} aria-hidden="true" />}
          </div>
          <div className="profile-names">
            <h1>{profile.displayName || profile.username}</h1>
            <p>
              @{profile.username}
              {profile.role !== 'member' && <span className="tag staff"><Shield size={12} aria-hidden="true" /> {profile.role}</span>}
              {profile.banned && <span className="tag banned">banned</span>}
              <span className="joined">Joined {date(profile.joined)}</span>
            </p>
            {profile.status && <p className="profile-status">{profile.status}</p>}
          </div>
          {profile.mine && (
            <button className="btn primary" type="button" onClick={() => setEditing(true)}><Pencil size={15} aria-hidden="true" /> Edit profile</button>
          )}
        </div>
      </header>

      <div className="profile-grid">
        <section className="card">
          <h2>About</h2>
          {profile.bio ? <p className="profile-bio">{profile.bio}</p> : <p className="muted">{profile.mine ? 'Tell other players about yourself: press Edit profile.' : 'No bio yet.'}</p>}
          <dl className="profile-stats">
            <div><dt>Builds</dt><dd>{stats.builds}</dd></div>
            <div><dt>Teams</dt><dd>{stats.teams}</dd></div>
            <div><dt>Likes</dt><dd>{stats.likes}</dd></div>
            <div><dt>Threads</dt><dd>{stats.threads}</dd></div>
            <div><dt>Replies</dt><dd>{stats.posts}</dd></div>
          </dl>
          {profile.games.length > 0 && (
            <>
              <h3><Gamepad2 size={15} aria-hidden="true" /> Plays</h3>
              <ul className="profile-games">
                {profile.games.map((id) => {
                  const game = gameById(id)
                  return game ? (
                    <li key={id} style={{ '--tab': game.accent } as CSSProperties}>
                      <span>{game.name}</span>
                      {profile.uids[id] && <code title="In-game ID">{profile.uids[id]}</code>}
                    </li>
                  ) : null
                })}
              </ul>
            </>
          )}
        </section>

        <section className="card">
          <h2><Star size={16} aria-hidden="true" /> Favourite characters</h2>
          {profile.mains.length === 0 ? <p className="muted">None picked yet.</p> : (
            <ul className="profile-mains">
              {profile.mains.map((main) => (
                <li key={`${main.game}-${main.name}`}>
                  <span className="main-pic">{main.image ? <img src={main.image} alt="" loading="lazy" /> : main.name.slice(0, 1)}</span>
                  <strong>{main.name}</strong>
                  <small>{gameById(main.game)?.short}</small>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card">
          <h2>Builds &amp; teams</h2>
          {guides.length === 0 ? <p className="muted">Nothing posted yet.</p> : (
            <ul className="profile-list">
              {guides.map((guide) => (
                <li key={guide.id}>
                  <a href={`#guide/${guide.id}`}>{guide.title}</a>
                  <small>{gameById(guide.game)?.short} · {guide.kind} · ▲ {guide.score} · {date(guide.created_at)}</small>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card">
          <h2>Forum threads</h2>
          {threads.length === 0 ? <p className="muted">No threads yet.</p> : (
            <ul className="profile-list">
              {threads.map((thread) => (
                <li key={thread.id}>
                  <a href={`#thread/${thread.id}`}>{thread.title}</a>
                  <small>{thread.game === 'general' ? 'General' : gameById(thread.game)?.short} · {thread.reply_count} replies · {date(thread.created_at)}</small>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </article>
  )
}

function ProfileEditor({ profile, onDone }: { profile: ProfileData; onDone: (saved: boolean) => void }) {
  const { user } = useAuth()
  const [form, setForm] = useState(profile)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [mainGame, setMainGame] = useState<LiveGame>((profile.games[0] as LiveGame) ?? 'genshin')
  const catalog = useCatalog(mainGame)
  const set = <K extends keyof ProfileData>(key: K, value: ProfileData[K]) => setForm((current) => ({ ...current, [key]: value }))

  async function upload(field: 'avatar' | 'cover', file: File | undefined) {
    if (!file) return
    setBusy(field)
    setError('')
    try { set(field, await uploadImage(file)) } catch (caught) { setError(caught instanceof Error ? caught.message : 'Upload failed.') } finally { setBusy('') }
  }

  async function save() {
    setBusy('save')
    setError('')
    try {
      await api('/api/profile', {
        displayName: form.displayName, avatar: form.avatar, cover: form.cover, bio: form.bio, accent: form.accent,
        profile: { games: form.games, mains: form.mains, uids: form.uids, status: form.status },
      })
      onDone(true)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not save.')
    } finally {
      setBusy('')
    }
  }

  const mainsHere = form.mains.filter((main) => main.game === mainGame).map((main) => main.name)
  if (!user || user.username.toLowerCase() !== profile.username.toLowerCase()) return null

  return (
    <section className="card profile-editor">
      <h1>Edit profile</h1>
      <div className="form">
        <div className="editor-row">
          <div className="avatar-edit">
            <div className="profile-avatar">{form.avatar ? <img src={form.avatar} alt="" /> : <UserRound size={42} aria-hidden="true" />}</div>
            <label className="btn ghost small">
              <Camera size={14} aria-hidden="true" /> {busy === 'avatar' ? 'Uploading…' : 'Upload avatar'}
              <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={(event) => void upload('avatar', event.target.files?.[0])} />
            </label>
            {form.avatar && <button className="link small" type="button" onClick={() => set('avatar', '')}>Remove</button>}
          </div>
          <div className="grow">
            <label>Display name<input value={form.displayName} maxLength={30} placeholder={profile.username} onChange={(event) => set('displayName', event.target.value)} /></label>
            <label>Status<input value={form.status} maxLength={60} placeholder="e.g. Saving for Furina rerun" onChange={(event) => set('status', event.target.value)} /></label>
          </div>
        </div>

        <label>Bio<textarea value={form.bio} maxLength={400} rows={4} placeholder="What do you play, who are your mains, what are you saving for?" onChange={(event) => set('bio', event.target.value)} /></label>

        <div>
          <span className="picker-label">Cover picture</span>
          <div className="cover-edit" style={form.cover ? { backgroundImage: `url("${form.cover.replace(/"/g, '%22')}")` } : undefined}>
            <label className="btn ghost small">
              <Camera size={14} aria-hidden="true" /> {busy === 'cover' ? 'Uploading…' : 'Upload cover'}
              <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={(event) => void upload('cover', event.target.files?.[0])} />
            </label>
            {form.cover && <button className="btn ghost small" type="button" onClick={() => set('cover', '')}><Trash2 size={14} aria-hidden="true" /> Remove</button>}
          </div>
        </div>

        <div>
          <span className="picker-label">Profile colour</span>
          <div className="swatches">
            {ACCENTS.map((color) => (
              <button key={color} type="button" className={form.accent === color ? 'on' : ''} style={{ background: color }} aria-label={`Colour ${color}`} onClick={() => set('accent', color)} />
            ))}
          </div>
        </div>

        <div>
          <span className="picker-label">Games you play (and your in-game ID, optional)</span>
          <ul className="game-checks">
            {GAMES.map((game) => {
              const on = form.games.includes(game.id)
              return (
                <li key={game.id} className={on ? 'on' : ''}>
                  <label>
                    <input type="checkbox" checked={on} onChange={() => set('games', on ? form.games.filter((id) => id !== game.id) : [...form.games, game.id])} />
                    {game.name}
                  </label>
                  {on && <input className="uid" value={form.uids[game.id] ?? ''} maxLength={30} placeholder="UID" onChange={(event) => set('uids', { ...form.uids, [game.id]: event.target.value })} />}
                </li>
              )
            })}
          </ul>
        </div>

        <div>
          <span className="picker-label">Favourite characters (up to 8, from any game)</span>
          <select value={mainGame} onChange={(event) => setMainGame(event.target.value as LiveGame)}>
            {GAMES.map((game) => <option key={game.id} value={game.id}>{game.name}</option>)}
          </select>
          <Picker
            key={mainGame}
            label="Character"
            list={catalog.units}
            value={mainsHere}
            max={Math.max(1, 8 - (form.mains.length - mainsHere.length))}
            onChange={(names) => {
              const others = form.mains.filter((main) => main.game !== mainGame)
              const picked = names.map((name) => ({ game: mainGame, name, image: catalog.units.find((unit) => unit.n === name)?.i ?? '' }))
              set('mains', [...others, ...picked].slice(0, 8))
            }}
          />
          {form.mains.length > 0 && (
            <ul className="profile-mains small">
              {form.mains.map((main) => (
                <li key={`${main.game}-${main.name}`}>
                  <span className="main-pic">{main.image ? <img src={main.image} alt="" /> : <EntryIcon list={[]} name={main.name} />}</span>
                  <strong>{main.name}</strong>
                  <button className="link small" type="button" onClick={() => set('mains', form.mains.filter((item) => item !== main))}>Remove</button>
                </li>
              ))}
            </ul>
          )}
          {catalog.units.length > 0 && !form.avatar && mainsHere[0] && (
            <button className="link small" type="button" onClick={() => set('avatar', form.mains.find((main) => main.image)?.image ?? '')}>Use my first favourite as avatar</button>
          )}
        </div>

        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="row-end">
          <button className="btn ghost" type="button" onClick={() => onDone(false)}>Cancel</button>
          <button className="btn primary" type="button" disabled={busy !== ''} onClick={() => void save()}>{busy === 'save' ? 'Saving…' : 'Save profile'}</button>
        </div>
      </div>
    </section>
  )
}
