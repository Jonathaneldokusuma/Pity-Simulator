import { neon } from '@neondatabase/serverless'
import type { NeonQueryFunction } from '@neondatabase/serverless'

// Rows come back as plain objects.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Sql = NeonQueryFunction<false, false> & ((strings: TemplateStringsArray, ...values: unknown[]) => Promise<Record<string, any>[]>)

let client: Sql | null = null
let schemaReady: Promise<void> | null = null

export function sql(): Sql {
  const url = process.env.DATABASE_URL ?? process.env.POSTGRES_URL
  if (!url) throw new HttpError(503, 'Database is not configured yet.')
  client ??= neon(url) as Sql
  return client
}

/** Creates the tables on first use, once per cold start. */
export function ensureSchema(): Promise<void> {
  schemaReady ??= (async () => {
    const db = sql()
    await db`CREATE TABLE IF NOT EXISTS users (
      id serial PRIMARY KEY,
      username text UNIQUE NOT NULL,
      pass_hash text NOT NULL,
      salt text NOT NULL,
      role text NOT NULL DEFAULT 'member',
      banned boolean NOT NULL DEFAULT false,
      created_at timestamptz NOT NULL DEFAULT now()
    )`
    // One account per name regardless of case ("GOD" and "god" are the same name).
    await db`CREATE UNIQUE INDEX IF NOT EXISTS users_username_lower ON users (lower(username))`
    // Profile customisation (all optional, shown as plain text).
    await db`ALTER TABLE users ADD COLUMN IF NOT EXISTS display_name text NOT NULL DEFAULT ''`
    await db`ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar text NOT NULL DEFAULT ''`
    await db`ALTER TABLE users ADD COLUMN IF NOT EXISTS cover text NOT NULL DEFAULT ''`
    await db`ALTER TABLE users ADD COLUMN IF NOT EXISTS bio text NOT NULL DEFAULT ''`
    await db`ALTER TABLE users ADD COLUMN IF NOT EXISTS accent text NOT NULL DEFAULT ''`
    await db`ALTER TABLE users ADD COLUMN IF NOT EXISTS profile jsonb NOT NULL DEFAULT '{}'`
    await db`CREATE TABLE IF NOT EXISTS sessions (
      token_hash text PRIMARY KEY,
      user_id int NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at timestamptz NOT NULL
    )`
    await db`CREATE TABLE IF NOT EXISTS auth_failures (
      key text NOT NULL,
      at timestamptz NOT NULL DEFAULT now()
    )`
    await db`CREATE TABLE IF NOT EXISTS banner_edits (
      id serial PRIMARY KEY,
      user_id int NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      game text NOT NULL,
      banner_id text,
      action text NOT NULL,
      data jsonb NOT NULL,
      note text NOT NULL DEFAULT '',
      status text NOT NULL DEFAULT 'pending',
      reviewer_id int REFERENCES users(id) ON DELETE SET NULL,
      review_note text NOT NULL DEFAULT '',
      created_at timestamptz NOT NULL DEFAULT now(),
      reviewed_at timestamptz
    )`
    await db`CREATE TABLE IF NOT EXISTS banner_overrides (
      game text NOT NULL,
      banner_id text NOT NULL,
      data jsonb NOT NULL,
      deleted boolean NOT NULL DEFAULT false,
      edit_id int,
      updated_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (game, banner_id)
    )`
    await db`CREATE TABLE IF NOT EXISTS guides (
      id serial PRIMARY KEY,
      kind text NOT NULL,
      game text NOT NULL,
      user_id int NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title text NOT NULL,
      character text NOT NULL DEFAULT '',
      members jsonb NOT NULL DEFAULT '[]',
      data jsonb NOT NULL DEFAULT '{}',
      body text NOT NULL DEFAULT '',
      score int NOT NULL DEFAULT 0,
      featured boolean NOT NULL DEFAULT false,
      hidden boolean NOT NULL DEFAULT false,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    )`
    await db`CREATE INDEX IF NOT EXISTS guides_game_kind ON guides (game, kind, hidden)`
    await db`CREATE TABLE IF NOT EXISTS guide_votes (
      guide_id int NOT NULL REFERENCES guides(id) ON DELETE CASCADE,
      user_id int NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      value int NOT NULL,
      PRIMARY KEY (guide_id, user_id)
    )`
    await db`CREATE TABLE IF NOT EXISTS forum_threads (
      id serial PRIMARY KEY,
      game text NOT NULL,
      user_id int NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title text NOT NULL,
      body text NOT NULL,
      reply_count int NOT NULL DEFAULT 0,
      pinned boolean NOT NULL DEFAULT false,
      locked boolean NOT NULL DEFAULT false,
      hidden boolean NOT NULL DEFAULT false,
      created_at timestamptz NOT NULL DEFAULT now(),
      last_post_at timestamptz NOT NULL DEFAULT now()
    )`
    await db`CREATE INDEX IF NOT EXISTS forum_threads_game ON forum_threads (game, hidden, last_post_at DESC)`
    await db`CREATE TABLE IF NOT EXISTS forum_posts (
      id serial PRIMARY KEY,
      thread_id int NOT NULL REFERENCES forum_threads(id) ON DELETE CASCADE,
      user_id int NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body text NOT NULL,
      hidden boolean NOT NULL DEFAULT false,
      created_at timestamptz NOT NULL DEFAULT now(),
      edited_at timestamptz
    )`
    await db`CREATE INDEX IF NOT EXISTS forum_posts_thread ON forum_posts (thread_id, created_at)`
    await db`CREATE TABLE IF NOT EXISTS uploads (
      id serial PRIMARY KEY,
      user_id int NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      url text NOT NULL,
      bytes int NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    )`
    await db`CREATE TABLE IF NOT EXISTS reports (
      id serial PRIMARY KEY,
      user_id int NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      target_type text NOT NULL,
      target_id int NOT NULL,
      reason text NOT NULL,
      resolved boolean NOT NULL DEFAULT false,
      created_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (user_id, target_type, target_id)
    )`
  })().catch((error) => {
    schemaReady = null
    throw error
  })
  return schemaReady
}

export class HttpError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  })
}

/** Wraps a handler: JSON errors, and same-origin checks on writes (CSRF). */
export function handler(fn: (request: Request) => Promise<Response>) {
  return async (request: Request): Promise<Response> => {
    try {
      if (request.method !== 'GET') {
        // Writes must come from this site's own pages (blocks cross-site request forgery).
        const origin = request.headers.get('origin')
        if (!origin || new URL(origin).host !== new URL(request.url).host) throw new HttpError(403, 'Cross-site request refused.')
        if (!(request.headers.get('content-type') ?? '').includes('application/json')) throw new HttpError(415, 'Send JSON.')
      }
      await ensureSchema()
      return await fn(request)
    } catch (error) {
      if (error instanceof HttpError) return json({ error: error.message }, error.status)
      console.error(error)
      return json({ error: 'Server error.' }, 500)
    }
  }
}

export async function readBody(request: Request, limit = 20_000): Promise<Record<string, unknown>> {
  const text = await request.text()
  if (text.length > limit) throw new HttpError(413, 'Request too large.')
  try {
    const body = JSON.parse(text) as unknown
    if (body && typeof body === 'object' && !Array.isArray(body)) return body as Record<string, unknown>
  } catch { /* fall through */ }
  throw new HttpError(400, 'Invalid JSON.')
}
