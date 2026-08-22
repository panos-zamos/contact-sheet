import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

export const DATA_DIR = process.env.DATA_DIR ?? path.join(process.cwd(), 'data');
export const IMAGE_DIR = path.join(DATA_DIR, 'images');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS session (
  id            TEXT PRIMARY KEY,
  created_at    INTEGER NOT NULL,
  last_seen_at  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS image (
  id          TEXT PRIMARY KEY,
  session_id  TEXT NOT NULL REFERENCES session(id),
  path        TEXT NOT NULL,
  mime        TEXT NOT NULL,
  bytes       INTEGER NOT NULL,
  width       INTEGER,
  height      INTEGER,
  created_at  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS node (
  id                TEXT PRIMARY KEY,
  session_id        TEXT NOT NULL REFERENCES session(id),
  parent_id         TEXT REFERENCES node(id),
  ref_image_id      TEXT REFERENCES image(id),
  prompt            TEXT NOT NULL,
  effective_prompt  TEXT,
  upsample          INTEGER NOT NULL DEFAULT 0,
  model             TEXT NOT NULL,
  seed              INTEGER,
  width             INTEGER,
  height            INTEGER,
  task_id           TEXT,
  polling_url       TEXT,
  status            TEXT NOT NULL,
  progress          REAL,
  cost_credits      REAL,
  input_mp          REAL,
  output_mp         REAL,
  error_detail      TEXT,
  image_id          TEXT REFERENCES image(id),
  created_at        INTEGER NOT NULL,
  finished_at       INTEGER
);

CREATE INDEX IF NOT EXISTS node_session ON node(session_id, created_at);
CREATE INDEX IF NOT EXISTS node_parent  ON node(parent_id);
CREATE INDEX IF NOT EXISTS image_session ON image(session_id);
`;

/**
 * Columns added after a database was first written. `CREATE TABLE IF NOT
 * EXISTS` leaves an existing table alone, so a column added to the schema
 * above never appears on a database that predates it. Adding one here makes
 * that happen once, in order, and never twice.
 */
const ADDED_COLUMNS: ReadonlyArray<readonly [string, string, string]> = [
  ['node', 'progress', 'REAL'],
  ['node', 'input_mp', 'REAL'],
  ['node', 'output_mp', 'REAL'],
];

export function migrate(db: Database.Database): void {
  for (const [table, column, type] of ADDED_COLUMNS) {
    const columns = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
    if (!columns.some((c) => c.name === column)) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
    }
  }
}

function open(): Database.Database {
  fs.mkdirSync(IMAGE_DIR, { recursive: true });
  const db = new Database(path.join(DATA_DIR, 'contact-sheet.sqlite'));
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.exec(SCHEMA);
  migrate(db);
  return db;
}

// next dev re-evaluates modules on every hot reload. A module-scope handle
// would open a new connection each time and leak the old one, so the handle
// lives on globalThis, which survives the reload.
const holder = globalThis as unknown as { __csDb?: Database.Database };
export const db: Database.Database = holder.__csDb ?? (holder.__csDb = open());

/** Status values the API returns, plus the one this app adds. */
export type NodeStatus =
  | 'Task not found' | 'Pending' | 'Reasoning' | 'Generating'
  | 'Request Moderated' | 'Content Moderated' | 'Ready' | 'Error' | 'Stored';

/** A node the interface can stop polling. */
export const TERMINAL: ReadonlySet<NodeStatus> = new Set<NodeStatus>([
  'Stored', 'Request Moderated', 'Content Moderated', 'Error', 'Task not found',
]);

export interface NodeRow {
  id: string;
  session_id: string;
  parent_id: string | null;
  ref_image_id: string | null;
  prompt: string;
  effective_prompt: string | null;
  upsample: number;
  model: string;
  seed: number | null;
  width: number | null;
  height: number | null;
  task_id: string | null;
  polling_url: string | null;
  status: NodeStatus;
  /** Null unless the model reports one. Only a non-null value draws a bar. */
  progress: number | null;
  cost_credits: number | null;
  /** Megapixels the vendor billed, in and out. `input_mp` is zero on a
   *  generation, so a non-zero value on an edit is the proof that the parent
   *  image reached the model. */
  input_mp: number | null;
  output_mp: number | null;
  error_detail: string | null;
  image_id: string | null;
  created_at: number;
  finished_at: number | null;
}

export interface ImageRow {
  id: string; session_id: string; path: string; mime: string;
  bytes: number; width: number | null; height: number | null; created_at: number;
}
