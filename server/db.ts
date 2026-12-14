import { neon } from "@neondatabase/serverless";

/**
 * Neon (serverless Postgres) access.
 *
 * Uses the HTTP driver, which is stateless and safe for Netlify Functions
 * (no connection pool to exhaust across cold starts).
 */

export function hasDatabase(): boolean {
  return !!process.env.DATABASE_URL;
}

type QueryFn = (text: string, params?: unknown[]) => Promise<Record<string, any>[]>;

let cachedQuery: QueryFn | null = null;

export function query(text: string, params: unknown[] = []): Promise<Record<string, any>[]> {
  if (!cachedQuery) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set");
    const sql = neon(url);
    cachedQuery = (t, p = []) => sql.query(t, p) as Promise<Record<string, any>[]>;
  }
  return cachedQuery(text, params);
}

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS characters (
    id text PRIMARY KEY,
    user_id text,
    name text NOT NULL,
    class text NOT NULL,
    level integer NOT NULL DEFAULT 1,
    experience integer NOT NULL DEFAULT 0,
    health integer NOT NULL DEFAULT 100,
    max_health integer NOT NULL DEFAULT 100,
    strength integer NOT NULL DEFAULT 10,
    magic integer NOT NULL DEFAULT 10,
    agility integer NOT NULL DEFAULT 10,
    defense integer NOT NULL DEFAULT 10,
    gold integer NOT NULL DEFAULT 0,
    unspent_points integer NOT NULL DEFAULT 0,
    current_location_id text NOT NULL DEFAULT 'village',
    equipment jsonb NOT NULL DEFAULT '{}'::jsonb,
    inventory jsonb NOT NULL DEFAULT '[]'::jsonb,
    explore_cooldown_until bigint NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS characters_user_idx ON characters (user_id, updated_at DESC)`,
  `CREATE TABLE IF NOT EXISTS character_quests (
    id text PRIMARY KEY,
    character_id text NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
    quest_id text NOT NULL,
    progress integer NOT NULL DEFAULT 0,
    completed boolean NOT NULL DEFAULT false,
    active boolean NOT NULL DEFAULT true
  )`,
  `CREATE INDEX IF NOT EXISTS character_quests_char_idx ON character_quests (character_id)`,
  `CREATE TABLE IF NOT EXISTS combat_sessions (
    id text PRIMARY KEY,
    character_id text NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
    enemy_id text NOT NULL,
    enemy_health integer NOT NULL,
    turn text NOT NULL DEFAULT 'player',
    active boolean NOT NULL DEFAULT true,
    next_enemy_attack_at bigint NOT NULL DEFAULT 0,
    last_enemy_attack_at bigint NOT NULL DEFAULT 0,
    last_enemy_attack_damage integer NOT NULL DEFAULT 0
  )`,
  `CREATE INDEX IF NOT EXISTS combat_sessions_char_idx ON combat_sessions (character_id) WHERE active`,
  `CREATE TABLE IF NOT EXISTS character_achievements (
    id text PRIMARY KEY,
    character_id text NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
    achievement_id text NOT NULL,
    unlocked_at bigint NOT NULL,
    UNIQUE (character_id, achievement_id)
  )`,
  `CREATE TABLE IF NOT EXISTS character_chests (
    character_id text NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
    chest_id text NOT NULL,
    opened_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (character_id, chest_id)
  )`,
];

let schemaReady: Promise<void> | null = null;

/** Creates tables on first use. Idempotent, so it is safe on every cold start. */
export function ensureSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = (async () => {
      for (const stmt of SCHEMA_STATEMENTS) {
        await query(stmt);
      }
    })().catch((err) => {
      schemaReady = null; // allow retry on next request
      throw err;
    });
  }
  return schemaReady;
}
