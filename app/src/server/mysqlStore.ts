// Main database on your own MySQL server (MySQL 8; MariaDB 10.6+ also works).
//
// The rest of the app talks to storage through a small collection/doc interface
// (collection().get(), doc().get/set/delete, batch()). This file provides that interface on MySQL,
// so every route, the login/users code, the Drive and Outlook connections and the table cache all
// work unchanged. MySQL is the only database.
//
// Storage layout: ONE MySQL TABLE PER APP ENTITY, all named abm_* so they never collide with
// tables that already exist in your database:
//   campaigns            -> abm_campaigns
//   target_accounts      -> abm_target_accounts
//   abm_users            -> abm_users
//   tbl_agent_tasks      -> abm_t_agent_tasks   (tables kept by the server's in-memory store)
//   _abm_meta            -> abm_meta            (small settings / version documents)
// Every table has: id (primary key), data (the full record as JSON text, checked to be valid JSON),
// campaign_id (indexed, read from the record), created_at, updated_at. `abm_collections` lists which table holds which entity and
// `abm_schema_migrations` records every table this code created.
//
// SAFETY: tables are only ever created with CREATE TABLE IF NOT EXISTS. Nothing is dropped, renamed
// or truncated, and tables not named in abm_collections are never read or written.
//
// Settings (any one style is enough):
//   MYSQL_URL or DATABASE_URL = mysql://user:password@host:3306/database
//   or MYSQL_HOST, MYSQL_PORT, MYSQL_USER, MYSQL_PASSWORD, MYSQL_DATABASE
//   or DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME
// Optional: MYSQL_SSL=true (hosted MySQL that requires TLS), MYSQL_POOL_SIZE (default 5).
import mysql from 'mysql2/promise';
import crypto from 'crypto';
import { spawn, execFile } from 'child_process';
import fs from 'fs';
import path from 'path';

const env = (...names: string[]) => { for (const n of names) { const v = process.env[n]; if (v != null && String(v).trim() !== '') return String(v).trim(); } return ''; };
const mysqlUrl = () => { const u = env('MYSQL_URL', 'DATABASE_URL'); return /^mysql:\/\//i.test(u) ? u : ''; };

export const mysqlConfigured = () => !!(mysqlUrl() || (env('MYSQL_HOST', 'DB_HOST') && env('MYSQL_DATABASE', 'DB_NAME', 'DB_DATABASE')));

/** Where the data lives, without the password (safe to show in the app and logs). */
export function mysqlInfo(): { host: string; port: number; database: string; user: string } {
  const u = mysqlUrl();
  if (u) { try { const p = new URL(u); return { host: p.hostname, port: Number(p.port || 3306), database: decodeURIComponent(p.pathname.replace(/^\//, '')), user: decodeURIComponent(p.username) }; } catch { /* fall through */ } }
  return { host: env('MYSQL_HOST', 'DB_HOST'), port: Number(env('MYSQL_PORT', 'DB_PORT') || 3306), database: env('MYSQL_DATABASE', 'DB_NAME', 'DB_DATABASE'), user: env('MYSQL_USER', 'DB_USER') };
}

/** MySQL table name for an app collection (deterministic, always starts with abm_, max 64 chars). */
export function tableFor(collection: string): string {
  let c = String(collection);
  if (c === '_abm_meta') return 'abm_meta';
  if (c.startsWith('tbl_')) c = 't_' + c.slice(4);
  let name = c.toLowerCase().replace(/[^a-z0-9_]/g, '_').replace(/^_+/, '');
  if (!name.startsWith('abm_')) name = 'abm_' + name;
  if (name.length > 64) name = name.slice(0, 55) + '_' + crypto.createHash('sha1').update(collection).digest('hex').slice(0, 8);
  return name;
}
const REGISTRY = 'abm_collections';
const MIGRATIONS = 'abm_schema_migrations';

// ---------------------------------------------------------------- keep a local MySQL running
// When the database is on this computer (localhost), the app itself makes sure MySQL stays up:
// 1. it starts the background keeper (scripts/keep-mysql.mjs), which starts MySQL again whenever it stops, and
// 2. when a query fails because MySQL is down, it starts MySQL, waits for it and tries the query once more.
// Turn this off with ABM_NO_MYSQL_KEEPER=1. A MySQL on another server is never touched.
const isLocalHost = () => /^(127\.0\.0\.1|localhost|::1)$/i.test(mysqlInfo().host || '');
const keeperOff = () => /^(1|true|yes)$/i.test(env('ABM_NO_MYSQL_KEEPER'));
let keeperStarted = false;
function startKeeper() {
  if (keeperStarted || keeperOff() || !isLocalHost()) return;
  keeperStarted = true;
  const file = [path.resolve(process.cwd(), '../scripts/keep-mysql.mjs'), path.resolve(process.cwd(), 'scripts/keep-mysql.mjs')].find(f => fs.existsSync(f));
  if (!file) return;
  try { spawn(process.execPath, [file], { detached: true, stdio: 'ignore' }).unref(); } catch { /* keeper is optional */ }
}
const DOWN = /ECONNREFUSED|PROTOCOL_CONNECTION_LOST|ECONNRESET|EPIPE|ETIMEDOUT|ER_SERVER_SHUTDOWN|ER_CON_COUNT_ERROR|not reachable|Pool is closed|closed state/i;
const isDown = (e: any) => DOWN.test(`${e?.code || ''} ${e?.message || ''}`);
let healing: Promise<boolean> | null = null;
/** MySQL on this computer is down: start it and wait until it answers (at most ~60 s). */
function healLocalMysql(): Promise<boolean> {
  if (keeperOff() || !isLocalHost()) return Promise.resolve(false);
  healing ||= (async () => {
    console.warn('[MySQL] not reachable, starting the local MySQL server...');
    const file = [path.resolve(process.cwd(), '../scripts/keep-mysql.mjs'), path.resolve(process.cwd(), 'scripts/keep-mysql.mjs')].find(f => fs.existsSync(f));
    await new Promise<void>(ok => {
      if (file) execFile(process.execPath, [file, '--once'], { timeout: 150_000 }, () => ok());
      else execFile('sh', ['-c', 'sudo -n service mysql start || service mysql start'], { timeout: 90_000 }, () => ok());
    });
    for (let i = 0; i < 30; i++) {
      try { const { waitForConnections, connectionLimit, maxIdle, idleTimeout, ...one } = connOptions(); void waitForConnections; void connectionLimit; void maxIdle; void idleTimeout;
        const c = await mysql.createConnection({ ...one, connectTimeout: 2000 }); await c.end(); console.log('[MySQL] the local MySQL server is running again.'); return true; }
      catch { await new Promise(r => setTimeout(r, 2000)); }
    }
    return false;
  })().finally(() => { setTimeout(() => { healing = null; }, 5_000); });
  return healing;
}
/** Runs a database call; if MySQL on this computer was down, starts it and runs the call once more. */
async function withHeal<T>(fn: () => Promise<T>): Promise<T> {
  try { return await fn(); }
  catch (e: any) {
    if (!isDown(e) || !(await healLocalMysql())) throw e;
    return fn();
  }
}

let pool: mysql.Pool | null = null;
let ready: Promise<void> | null = null;
const known = new Map<string, string>();        // collection -> table (created / verified)
const creating = new Map<string, Promise<string>>();

function connOptions(): any {
  // TLS: MYSQL_SSL=true turns it on, MYSQL_SSL=false turns it off. Unset, it is on for hosted databases that require it
  // (TiDB Cloud, Aiven, PlanetScale, Azure, DigitalOcean), so a Vercel deploy works with only the connection URL.
  const sslSetting = env('MYSQL_SSL', 'DB_SSL');
  const needsTls = /tidbcloud\.com$|aivencloud\.com$|psdb\.cloud$|mysql\.database\.azure\.com$|ondigitalocean\.com$/i.test(mysqlInfo().host || '');
  const sslOn = sslSetting ? /^(1|true|yes|required)$/i.test(sslSetting) : needsTls;
  const ssl = sslOn ? { rejectUnauthorized: true, minVersion: 'TLSv1.2' } : undefined; // TiDB Cloud needs TLS 1.2+
  // MySQL 8's default login (caching_sha2_password) needs the server's RSA key when TLS is off.
  // Fetching it is safe on this machine (127.0.0.1 / localhost); for remote servers use MYSQL_SSL=true
  // or set MYSQL_ALLOW_PUBLIC_KEY_RETRIEVAL=true on purpose.
  const host = mysqlInfo().host;
  const allowPublicKeyRetrieval = /^(1|true|yes)$/i.test(env('MYSQL_ALLOW_PUBLIC_KEY_RETRIEVAL')) || (!ssl && /^(127\.0\.0\.1|localhost|::1)$/i.test(host));
  const common = { allowPublicKeyRetrieval, waitForConnections: true, connectionLimit: Number(env('MYSQL_POOL_SIZE') || 5), maxIdle: 5, idleTimeout: 30_000, // close idle connections before TiDB Cloud/load balancers drop them
     enableKeepAlive: true, charset: 'utf8mb4', ...(ssl ? { ssl } : {}) };
  const u = mysqlUrl();
  return u ? { uri: u, ...common } : {
    host: env('MYSQL_HOST', 'DB_HOST'), port: Number(env('MYSQL_PORT', 'DB_PORT') || 3306),
    user: env('MYSQL_USER', 'DB_USER'), password: env('MYSQL_PASSWORD', 'DB_PASSWORD', 'DB_PASS'),
    database: env('MYSQL_DATABASE', 'DB_NAME', 'DB_DATABASE'), ...common,
  };
}
function getPool(): mysql.Pool {
  if (pool) return pool;
  startKeeper();
  pool = mysql.createPool(connOptions());
  // A connection the server already closed (idle timeout, TiDB Cloud restart) fails once; retry on a fresh one.
  const lost = (e: any) => /PROTOCOL_CONNECTION_LOST|ECONNRESET|EPIPE|ETIMEDOUT|ER_CLIENT_INTERACTION_TIMEOUT|closed state|Connection lost/i.test(`${e?.code} ${e?.message}`);
  for (const m of ['query', 'execute'] as const) {
    const orig = (pool as any)[m].bind(pool);
    (pool as any)[m] = async (...a: any[]) => { try { return await orig(...a); } catch (e) { if (!lost(e)) throw e; return orig(...a); } };
  }
  pool.on('connection', (c: any) => c.on?.('error', () => {})); // a dropped idle connection must not crash the app
  return pool;
}

async function db(): Promise<mysql.Pool> {
  const p = getPool();
  ready ||= (async () => {
    await p.query(`CREATE TABLE IF NOT EXISTS \`${MIGRATIONS}\` (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(191) NOT NULL,
      applied_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      UNIQUE KEY uq_name (name)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    await p.query(`CREATE TABLE IF NOT EXISTS \`${REGISTRY}\` (
      collection VARCHAR(191) NOT NULL PRIMARY KEY,
      table_name VARCHAR(64) NOT NULL,
      created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      UNIQUE KEY uq_table (table_name)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    await p.query(`INSERT IGNORE INTO \`${MIGRATIONS}\` (name) VALUES ('001_registry_and_migrations')`);
    const [rows]: any = await p.query(`SELECT collection, table_name FROM \`${REGISTRY}\``);
    for (const r of rows) known.set(String(r.collection), String(r.table_name));
    const i = mysqlInfo();
    console.log(`[MySQL] connected: ${i.host}:${i.port}/${i.database} (${known.size} app tables)`);
  })().catch((e: any) => { ready = null; throw new Error(`MySQL is not reachable (${e?.code || e?.message}). Check the MySQL settings and that the server is running.`); });
  await ready;
  return p;
}

/** Returns the table for a collection, creating it (and recording the migration) the first time. */
async function ensureTable(collection: string, create: boolean): Promise<string | null> {
  const p = await db();
  const have = known.get(collection);
  if (have) return have;
  if (!create) return null;
  let job = creating.get(collection);
  if (!job) {
    job = (async () => {
      const t = tableFor(collection);
      await p.query(`CREATE TABLE IF NOT EXISTS \`${t}\` (
        id VARCHAR(700) NOT NULL,
        data LONGTEXT NOT NULL,
        wrapped TINYINT(1) NOT NULL DEFAULT 0,
        campaign_id VARCHAR(255) GENERATED ALWAYS AS (CASE WHEN JSON_UNQUOTE(JSON_EXTRACT(data, '$.campaign_id')) = 'null' THEN NULL ELSE JSON_UNQUOTE(JSON_EXTRACT(data, '$.campaign_id')) END) STORED,
        created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        PRIMARY KEY (id),
        KEY idx_campaign (campaign_id),
        CHECK (JSON_VALID(data))
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin`);
      await p.query(`INSERT IGNORE INTO \`${REGISTRY}\` (collection, table_name) VALUES (?, ?)`, [collection, t]);
      await p.query(`INSERT IGNORE INTO \`${MIGRATIONS}\` (name) VALUES (?)`, [`create_table_${t}`]);
      known.set(collection, t);
      return t;
    })().finally(() => creating.delete(collection));
    creating.set(collection, job);
  }
  return job;
}

// Values are stored as plain JSON; keep exactly that (Dates become ISO strings, undefined is dropped).
const plain = (v: any) => JSON.parse(JSON.stringify(v ?? {}));
const merge = (a: any, b: any) => ({ ...(a || {}), ...plain(b) });
const parse = (s: any) => { if (s && typeof s === 'object') return s; try { return JSON.parse(String(s)); } catch { return undefined; } };
// App records arrive as { _json: "<record>", _updated }: the record itself is stored in `data` (exact text,
// readable in any MySQL tool) and handed back in the same shape.
const isWrapped = (v: any) => v && typeof v === 'object' && typeof v._json === 'string' && Object.keys(v).every(k => k === '_json' || k === '_updated');
const fromRow = (r: any) => r.wrapped ? { _json: String(r.data), _updated: r.updated_at instanceof Date ? r.updated_at.toISOString() : String(r.updated_at || '') } : parse(r.data);

type Op = { kind: 'set' | 'delete'; c: string; id: string; v?: any; merge?: boolean };

const runOps = (ops: Op[]): Promise<void> => withHeal(() => runOpsOnce(ops));
async function runOpsOnce(ops: Op[]): Promise<void> {
  if (!ops.length) return;
  const tables = new Map<string, string | null>();
  for (const o of ops) if (!tables.has(o.c)) tables.set(o.c, await ensureTable(o.c, o.kind === 'set'));
  const conn = await (await db()).getConnection();
  try {
    await conn.beginTransaction();
    for (const o of ops) {
      const t = tables.get(o.c);
      if (!t) continue; // delete in a collection that was never created: nothing to do
      if (o.kind === 'delete') { await conn.query(`DELETE FROM \`${t}\` WHERE id = ?`, [o.id]); continue; }
      if (!o.merge && isWrapped(o.v)) {
        await conn.query(`INSERT INTO \`${t}\` (id, data, wrapped) VALUES (?, ?, 1) ON DUPLICATE KEY UPDATE data = VALUES(data), wrapped = 1`, [o.id, o.v._json]);
        continue;
      }
      let val = plain(o.v);
      if (o.merge) {
        const [rows]: any = await conn.query(`SELECT data, wrapped, updated_at FROM \`${t}\` WHERE id = ? FOR UPDATE`, [o.id]);
        if (rows.length) val = merge(fromRow(rows[0]), o.v);
      }
      await conn.query(`INSERT INTO \`${t}\` (id, data, wrapped) VALUES (?, ?, 0) ON DUPLICATE KEY UPDATE data = VALUES(data), wrapped = 0`, [o.id, JSON.stringify(val)]);
    }
    await conn.commit();
  } catch (e) {
    try { await conn.rollback(); } catch { /* ignore */ }
    throw e;
  } finally { conn.release(); }
}

function docRef(c: string, id: string): any {
  return {
    id, _c: c, _id: id,
    get: () => withHeal(async () => {
      const t = await ensureTable(c, false);
      let d: any;
      if (t) { const [rows]: any = await (await db()).query(`SELECT data, wrapped, updated_at FROM \`${t}\` WHERE id = ?`, [id]); d = rows.length ? fromRow(rows[0]) : undefined; }
      return { id, exists: d !== undefined, data: () => (d === undefined ? undefined : plain(d)) };
    }),
    set: (v: any, o?: { merge?: boolean }) => runOps([{ kind: 'set', c, id, v, merge: !!o?.merge }]),
    delete: () => runOps([{ kind: 'delete', c, id }]),
  };
}

function collectionRef(c: string): any {
  return {
    id: c,
    doc: (id: string) => docRef(c, id),
    get: () => withHeal(async () => {
      const t = await ensureTable(c, false);
      if (!t) return { docs: [], size: 0 };
      const [rows]: any = await (await db()).query(`SELECT id, data, wrapped, updated_at FROM \`${t}\` ORDER BY created_at, id`);
      const docs = (rows as any[]).map(r => ({ id: String(r.id), v: fromRow(r) })).filter(x => x.v !== undefined);
      return { docs: docs.map(x => ({ id: x.id, data: () => plain(x.v) })), size: docs.length };
    }),
  };
}

/** Small collection/doc client backed by MySQL (only the calls this app uses). */
export function mysqlClient(): any {
  return {
    settings() {},
    collection: (c: string) => collectionRef(c),
    listCollections: async () => { await withHeal(db); return [...known.keys()].map(collectionRef); },
    batch() {
      const ops: Op[] = [];
      return {
        set: (ref: any, v: any, o?: { merge?: boolean }) => { ops.push({ kind: 'set', c: ref._c, id: ref._id, v, merge: !!o?.merge }); },
        delete: (ref: any) => { ops.push({ kind: 'delete', c: ref._c, id: ref._id }); },
        commit: () => runOps(ops),
      };
    },
  };
}

/** Connection check + per-table record counts for the Data storage page. */
export async function mysqlPing(): Promise<{ ok: boolean; records?: number; tables?: { collection: string; table: string; rows: number }[]; error?: string }> {
  try {
    const p = await withHeal(db);
    const tables: { collection: string; table: string; rows: number }[] = [];
    for (const [collection, table] of known) {
      const [r]: any = await p.query(`SELECT COUNT(*) AS n FROM \`${table}\``);
      tables.push({ collection, table, rows: Number(r[0]?.n || 0) });
    }
    tables.sort((a, b) => a.table.localeCompare(b.table));
    return { ok: true, records: tables.reduce((s, x) => s + x.rows, 0), tables };
  } catch (e: any) { return { ok: false, error: String(e?.message || e).slice(0, 200) }; }
}

export const __resetMysqlForTest = () => { pool = null; ready = null; known.clear(); creating.clear(); };

/** The shared MySQL connection pool (creates the base tables on first use). For modules that need real SQL. */
export const mysqlPool = () => withHeal(db);
