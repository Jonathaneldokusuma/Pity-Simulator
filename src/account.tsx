import { useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { LogOut, Shield, UserRound, X } from 'lucide-react'
import type { LiveBanner, LiveGame } from './liveBanners'
import { api, draftFrom, draftToBanner, useAuth } from './session'
import type { BannerDraft, User } from './session'

/* ---------- shared modal ---------- */

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="icon-btn" type="button" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  )
}

/* ---------- login / register ---------- */

export function AuthModal({ onClose, reason }: { onClose: () => void; reason?: string }) {
  const { setUser } = useAuth()
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [setupCode, setSetupCode] = useState('')
  const [showSetup, setShowSetup] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const [confirm, setConfirm] = useState('')
  // Same rules the server applies, shown live while typing.
  const checks = [
    ['3–20 letters, numbers or _ in the username', /^[A-Za-z0-9_]{3,20}$/.test(username)],
    ['At least 10 characters', password.length >= 10],
    ['Letters plus a number or symbol', /[A-Za-z]/.test(password) && /[^A-Za-z]/.test(password)],
    ['Does not contain the username', !username || !password.toLowerCase().includes(username.toLowerCase())],
    ['At least 6 different characters', new Set(password).size >= 6],
    ['Both passwords match', password.length > 0 && password === confirm],
  ] as const
  const ready = mode === 'login' || checks.every(([, ok]) => ok)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!ready) { setError('Check the password rules below.'); return }
    setBusy(true)
    setError('')
    try {
      const payload = await api<{ user: User }>('/api/auth', { action: mode, username, password, setupCode: setupCode || undefined })
      setUser(payload.user)
      onClose()
      // New players land on their profile to set it up.
      if (mode === 'register') location.hash = `#user/${encodeURIComponent(payload.user.username)}`
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Something went wrong.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title={mode === 'login' ? 'Log in' : 'Create an account'} onClose={onClose}>
      {reason && <p className="modal-note">{reason}</p>}
      <form className="form" onSubmit={submit}>
        <label>
          Username
          <input autoFocus autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} required minLength={3} maxLength={20} pattern="[A-Za-z0-9_]+" />
        </label>
        <label>
          Password
          <input type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={password} onChange={(event) => setPassword(event.target.value)} required minLength={mode === 'register' ? 10 : 1} maxLength={200} />
        </label>
        {mode === 'register' && (
          <>
            <label>
              Confirm password
              <input type="password" autoComplete="new-password" value={confirm} onChange={(event) => setConfirm(event.target.value)} required maxLength={200} />
            </label>
            <ul className="pw-checks">
              {checks.map(([label, ok]) => <li key={label} className={ok ? 'ok' : ''}>{ok ? '✓' : '•'} {label}</li>)}
            </ul>
          </>
        )}
        {mode === 'register' && (showSetup ? (
          <label>
            Admin setup code
            <input type="password" autoComplete="off" value={setupCode} onChange={(event) => setSetupCode(event.target.value)} />
          </label>
        ) : (
          <button className="link small" type="button" onClick={() => setShowSetup(true)}>I have an admin setup code</button>
        ))}
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="btn primary" type="submit" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Register'}</button>
      </form>
      <p className="modal-switch">
        {mode === 'login' ? 'New here?' : 'Already have an account?'}{' '}
        <button className="link" type="button" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError('') }}>
          {mode === 'login' ? 'Create an account' : 'Log in'}
        </button>
      </p>
    </Modal>
  )
}

/* ---------- account menu in the top bar ---------- */

export function AccountButton({ onLogin }: { onLogin: () => void }) {
  const { user, loaded, logout } = useAuth()
  if (!loaded) return null
  if (!user) {
    return (
      <button className="btn ghost" type="button" onClick={onLogin}>
        <UserRound size={16} aria-hidden="true" />
        <span>Log in / Sign up</span>
      </button>
    )
  }
  return (
    <>
      {user.role !== 'member' && (
        <a className="btn ghost" href="#admin">
          <Shield size={16} aria-hidden="true" />
          <span>Admin</span>
        </a>
      )}
      <a className="btn ghost account-chip" href={`#user/${encodeURIComponent(user.username)}`} title="Your profile">
        {user.avatar ? <img src={user.avatar} alt="" /> : <UserRound size={16} aria-hidden="true" />}
        <span>{user.displayName || user.username}</span>
      </a>
      <button className="icon-btn" type="button" onClick={() => void logout()} title="Log out" aria-label="Log out">
        <LogOut size={16} aria-hidden="true" />
      </button>
    </>
  )
}

/* ---------- banner form (community suggestion or admin edit) ---------- */

export function BannerFields({ draft, onChange }: { draft: BannerDraft; onChange: (draft: BannerDraft) => void }) {
  const set = (key: keyof BannerDraft) => (event: { target: { value: string } }) => onChange({ ...draft, [key]: event.target.value })
  const preview = draft.art || draft.portrait || draft.imageUrl
  return (
    <div className="banner-fields">
      <label className="span-2">Banner name<input value={draft.name} onChange={set('name')} required maxLength={80} placeholder="e.g. Furina" /></label>
      <label>Version<input value={draft.version} onChange={set('version')} required maxLength={20} placeholder="3.8 or 2026.12" /></label>
      <label>Phase<input type="number" min={0} max={9} value={draft.phase} onChange={set('phase')} /></label>
      <label>Start date<input value={draft.startAt} onChange={set('startAt')} required placeholder="2026-12-13" /></label>
      <label>Category
        <select value={draft.category} onChange={set('category')}>
          <option value="">Character / main limited</option>
          <option value="weapon">Weapon / light cone</option>
          <option value="chronicled">Chronicled</option>
          <option value="limited">Limited (special)</option>
          <option value="standard">Standard</option>
        </select>
      </label>
      <label className="span-2">Featured 5★ (comma separated)<input value={draft.featured} onChange={set('featured')} placeholder="Furina, Neuvillette" /></label>
      <label className="span-2">Rate-up 4★ (comma separated)<input value={draft.fourStars} onChange={set('fourStars')} placeholder="Charlotte, Chongyun, Bennett" /></label>
      <label className="span-2">Icon image link (https)<input value={draft.imageUrl} onChange={set('imageUrl')} required type="url" placeholder="https://…" /></label>
      <label className="span-2">Banner art link (optional, the wide official banner)<input value={draft.art} onChange={set('art')} type="url" placeholder="https://…" /></label>
      <label className="span-2">Portrait link (optional, full character art)<input value={draft.portrait} onChange={set('portrait')} type="url" placeholder="https://…" /></label>
      <label className="check span-2"><input type="checkbox" checked={draft.collab} onChange={(event) => onChange({ ...draft, collab: event.target.checked })} /> Collaboration banner</label>
      {preview && <img className="field-preview span-2" src={preview} alt="Preview" referrerPolicy="no-referrer" />}
    </div>
  )
}

/** Opened from the banner picker: suggest a fix, a new banner or a removal. */
export function BannerEditor({ game, gameName, banner, onClose, onSaved }: {
  game: LiveGame; gameName: string; banner?: LiveBanner; onClose: () => void; onSaved: () => void
}) {
  const { user } = useAuth()
  const [draft, setDraft] = useState(() => draftFrom(banner))
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [done, setDone] = useState('')
  const [busy, setBusy] = useState(false)
  const staff = user && user.role !== 'member'

  async function send(action: 'add' | 'edit' | 'delete') {
    setBusy(true)
    setError('')
    try {
      if (staff) {
        await api('/api/admin', action === 'delete'
          ? { action: 'remove-banner', game, bannerId: banner?.id }
          : { action: 'set-banner', game, bannerId: banner?.id, banner: draftToBanner(draft) })
        setDone(action === 'delete' ? 'Banner hidden.' : 'Saved. It is live now.')
        onSaved()
      } else {
        await api('/api/edits', { game, action, bannerId: banner?.id, banner: draftToBanner(draft), note })
        setDone('Thanks! Your suggestion is waiting for an admin to review it.')
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Something went wrong.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title={`${banner ? 'Edit' : 'Add'} a ${gameName} banner`} onClose={onClose} wide>
      {done ? (
        <>
          <p className="modal-note">{done}</p>
          <button className="btn primary" type="button" onClick={onClose}>Close</button>
        </>
      ) : (
        <form className="form" onSubmit={(event) => { event.preventDefault(); void send(banner ? 'edit' : 'add') }}>
          {!staff && <p className="modal-note">Your change goes to the admin for review before it shows on the site.</p>}
          <BannerFields draft={draft} onChange={setDraft} />
          {!staff && (
            <label>What did you change, and where is it from? (optional)
              <textarea value={note} onChange={(event) => setNote(event.target.value)} maxLength={500} rows={2} placeholder="Link to the official announcement…" />
            </label>
          )}
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="form-actions">
            {banner && (
              <button className="btn danger" type="button" disabled={busy} onClick={() => { if (confirm(staff ? 'Hide this banner from the site?' : 'Suggest removing this banner?')) void send('delete') }}>
                {staff ? 'Hide banner' : 'Suggest removal'}
              </button>
            )}
            <button className="btn primary" type="submit" disabled={busy}>
              {busy ? 'Sending…' : staff ? 'Save' : 'Send for review'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  )
}
