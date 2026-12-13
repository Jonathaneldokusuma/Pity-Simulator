import { useCallback, useEffect, useState } from 'react'
import type { LiveBanner } from './liveBanners'

export type User = { id: number; username: string; role: 'member' | 'moderator' | 'admin'; banned: boolean; avatar?: string; displayName?: string }

/** Re-reads the signed-in user (after a profile change). */
export function refreshUser() {
  loading = null
  return loadUser()
}

export class ApiError extends Error {}

export async function api<T>(path: string, body?: object): Promise<T> {
  const response = await fetch(path, body
    ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin' }
    : { credentials: 'same-origin' })
  const payload = (await response.json().catch(() => ({}))) as T & { error?: string }
  if (!response.ok) throw new ApiError(payload.error ?? `Request failed (${response.status}).`)
  return payload
}

/* ---------- session state shared by every component ---------- */

let currentUser: User | null = null
let loaded = false
const listeners = new Set<() => void>()

function setUser(user: User | null) {
  currentUser = user
  loaded = true
  listeners.forEach((listener) => listener())
}

let loading: Promise<void> | null = null
function loadUser() {
  loading ??= api<{ user: User | null }>('/api/auth').then((payload) => setUser(payload.user)).catch(() => setUser(null))
  return loading
}

export function useAuth() {
  const [, rerender] = useState(0)
  useEffect(() => {
    const listener = () => rerender((count) => count + 1)
    listeners.add(listener)
    void loadUser()
    return () => { listeners.delete(listener) }
  }, [])
  const logout = useCallback(async () => {
    await api('/api/auth', { action: 'logout' }).catch(() => undefined)
    setUser(null)
  }, [])
  return { user: currentUser, loaded, setUser, logout }
}

export type BannerDraft = {
  name: string; version: string; phase: string; startAt: string; category: string
  imageUrl: string; art: string; portrait: string; featured: string; fourStars: string; collab: boolean
}

export function draftFrom(banner?: Partial<LiveBanner>): BannerDraft {
  return {
    name: banner?.name ?? '',
    version: banner?.version ?? '',
    phase: String(banner?.phase ?? 1),
    startAt: banner?.startAt ?? new Date().toISOString().slice(0, 10),
    category: banner?.category ?? '',
    imageUrl: banner?.imageUrl ?? '',
    art: banner?.art ?? '',
    portrait: banner?.portrait ?? '',
    featured: (banner?.featured ?? []).join(', '),
    fourStars: (banner?.fourStars ?? []).join(', '),
    collab: banner?.collab ?? false,
  }
}

export function draftToBanner(draft: BannerDraft) {
  const list = (text: string) => text.split(',').map((item) => item.trim()).filter(Boolean)
  return { ...draft, phase: Number(draft.phase), featured: list(draft.featured), fourStars: list(draft.fourStars) }
}

