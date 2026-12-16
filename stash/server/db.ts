import path from 'path';
import crypto from 'crypto';
import fs from 'fs';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const DATA_DIR = process.env.DATA_DIR || './data';
const DB_PATH = path.join(DATA_DIR, 'stash.db');

fs.mkdirSync(DATA_DIR, { recursive: true });

// Use better-sqlite3 in production/Docker; fall back cleanly to Node 24's built-in
// node:sqlite (DatabaseSync) on Windows dev machines without C++ build tools.
let db: any;
try {
  const BetterSqlite3 = require('better-sqlite3');
  db = new BetterSqlite3(DB_PATH);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
} catch {
  const { DatabaseSync } = require('node:sqlite');
  const raw = new DatabaseSync(DB_PATH);
  raw.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  db = {
    exec: (sql: string) => raw.exec(sql),
    prepare: (sql: string) => raw.prepare(sql),
    pragma: (p: string) => raw.exec(`PRAGMA ${p};`),
    transaction: <T extends (...args: any[]) => any>(fn: T) => {
      return (...args: Parameters<T>): ReturnType<T> => {
        raw.exec('BEGIN');
        try {
          const out = fn(...args);
          raw.exec('COMMIT');
          return out;
        } catch (err) {
          raw.exec('ROLLBACK');
          throw err;
        }
      };
    },
  };
}

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    expires_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS categories (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    name_es TEXT NOT NULL,
    amount REAL NOT NULL DEFAULT 0,
    target_amount REAL NOT NULL DEFAULT 1500,
    icon TEXT NOT NULL DEFAULT '',
    color TEXT NOT NULL DEFAULT '#6366f1',
    sort_order INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS transactions (
    id TEXT PRIMARY KEY,
    category_id TEXT NOT NULL REFERENCES categories(id),
    user_id TEXT NOT NULL REFERENCES users(id),
    amount REAL NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('deposit', 'withdrawal')),
    note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS app_config (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  -- Strictly isolated per-person private AI context (Partner A and Partner B NEVER cross)
  CREATE TABLE IF NOT EXISTS partner_contexts (
    user_id TEXT PRIMARY KEY REFERENCES users(id),
    onboarded INTEGER NOT NULL DEFAULT 0,
    profile_json TEXT NOT NULL DEFAULT '{}',
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  -- Private partner invite links (created by user; never sent automatically)
  CREATE TABLE IF NOT EXISTS invites (
    code TEXT PRIMARY KEY,
    created_by TEXT NOT NULL REFERENCES users(id),
    invitee_name TEXT NOT NULL DEFAULT '',
    used_by TEXT,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  -- Birthdays, anniversaries, and programmed envelope reminders
  CREATE TABLE IF NOT EXISTS occasions (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    event_date TEXT NOT NULL,
    target_amount REAL NOT NULL DEFAULT 0,
    saved_amount REAL NOT NULL DEFAULT 0,
    envelope_id TEXT NOT NULL DEFAULT 'pleasure',
    kind TEXT NOT NULL DEFAULT 'birthday' CHECK (kind IN ('birthday', 'anniversary', 'bill', 'goal')),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  -- Nelson Nash Family Bank: self-loans from the household pool for cash-flowing assets
  CREATE TABLE IF NOT EXISTS family_loans (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    principal REAL NOT NULL,
    repaid REAL NOT NULL DEFAULT 0,
    self_interest_pct REAL NOT NULL DEFAULT 5.0,
    monthly_cashflow_est REAL NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'repaid')),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  -- Connected Composio OAuth integrations (metadata only; no raw secrets stored)
  CREATE TABLE IF NOT EXISTS composio_connections (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id),
    app_slug TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    connected_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  -- Land & Ejido due-diligence tracker (Mexico / US parcels)
  CREATE TABLE IF NOT EXISTS land_parcels (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    location TEXT NOT NULL,
    area_sqm REAL NOT NULL DEFAULT 1000,
    price_usd REAL NOT NULL DEFAULT 0,
    title_type TEXT NOT NULL DEFAULT 'ejido_certificado',
    dist_coast_km REAL NOT NULL DEFAULT 10,
    water_source TEXT NOT NULL DEFAULT 'cistern',
    use_case TEXT NOT NULL DEFAULT 'farm_dome',
    listing_url TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    checklist_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

// Safe additive column migrations for existing SQLite databases
try {
  db.exec(`ALTER TABLE categories ADD COLUMN target_amount REAL NOT NULL DEFAULT 1500`);
} catch {
  // column already exists
}
try {
  db.exec(`ALTER TABLE users ADD COLUMN email TEXT DEFAULT ''`);
} catch {
  // column already exists
}

// Seed or sync server-side PIN from STASH_PIN env (never hardcoded in repo)
function hashPin(pin: string): string {
  return crypto.createHash('sha256').update(pin + 'stash-salt-2024').digest('hex');
}

const configStmt = db.prepare('SELECT value FROM app_config WHERE key = ?');
if (process.env.STASH_PIN) {
  db.prepare(
    `INSERT INTO app_config (key, value) VALUES ('pin_hash', ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`
  ).run(hashPin(process.env.STASH_PIN));
} else if (!configStmt.get('pin_hash')) {
  db.prepare('INSERT INTO app_config (key, value) VALUES (?, ?)').run('pin_hash', hashPin('1234'));
}

// Seed default categories if empty
const catCount = db.prepare('SELECT COUNT(*) as count FROM categories').get() as { count: number };
if (catCount.count === 0) {
  const insertCat = db.prepare(
    'INSERT INTO categories (id, name, name_es, amount, target_amount, icon, color, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  );
  const defaults = [
    ['saving', 'Saving', 'Ahorro', 2200, 5000, '💰', '#10B981', 0],
    ['giving', 'Giving', 'Diezmo', 1400, 2000, '🤲', '#8B5CF6', 1],
    ['travel', 'Travel', 'Viajes', 0, 2500, '✈️', '#3B82F6', 2],
    ['kupuri', 'Kupuri', 'Kupuri', 2000, 4000, '🌟', '#F59E0B', 3],
    ['bills', 'Bills', 'Cuentas', 800, 1500, '📄', '#EF4444', 4],
    ['emergency', 'Emergency', 'Emergencia', 2000, 5000, '🚨', '#F97316', 5],
    ['pleasure', 'Pleasure', 'Placer', 500, 1000, '🎉', '#EC4899', 6],
    ['medical', 'Medical', 'Médico', 0, 1500, '🏥', '#06B6D4', 7],
    ['car', 'Car', 'Auto', 0, 15000, '🚗', '#64748B', 8],
  ];
  const seedAll = db.transaction(() => {
    for (const cat of defaults) {
      insertCat.run(...cat);
    }
  });
  seedAll();
}

export { db, hashPin };
